import express from "express";
import session from "express-session";
import compression from "compression";
import { rateLimit } from "express-rate-limit";
import { randomUUID, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { change, col, view } from "./db.ts";
import {
  warning,
  valid,
  schemas,
  places,
  authorize,
  Denied,
} from "./domain.ts";
import { html } from "./public.ts";
export function server(site = "http://localhost:3000", index = false) {
  const base = new URL(site).origin;
  if (!/^https?:\/\//.test(base)) throw Error("Invalid site");
  const app = express();
  app.disable("x-powered-by");
  app.enable("case sensitive routing");
  app.enable("strict routing");
  app.use(compression(), (req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
    });
    if (!index || !["/", "/how-it-works"].includes(req.path))
      res.set("X-Robots-Tag", "noindex, nofollow");
    next();
  });
  app.get("/health", (_, r) => r.json({ ok: true }));
  app.get("/robots.txt", (_, r) =>
    r
      .type("text")
      .send(
        "User-agent: *\n" +
          (index
            ? "Allow: /$\nAllow: /how-it-works$\nDisallow: /\nSitemap: " +
              base +
              "/sitemap.xml"
            : "Disallow: /"),
      ),
  );
  app.get("/sitemap.xml", (_, r) =>
    r
      .type("xml")
      .send(
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
          (index
            ? ["/", "/how-it-works"]
                .map((p) => "<url><loc>" + base + p + "</loc></url>")
                .join("")
            : "") +
          "</urlset>",
      ),
  );
  app.get(["/", "/how-it-works"], (q, r) => r.send(html(q.path, base, index)));
  app.use("/assets", express.static("dist/assets"));
  app.use(["/api", "/app", "/check", "/report"], (_, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });
  app.get(["/app", "/check", "/report"], (q, r) =>
    r.send(html(q.path, base, false)),
  );
  app.set("trust proxy", "loopback");
  app.use(
    "/api",
    express.json({ limit: "5kb" }),
    session({
      name: "park",
      secret: randomBytes(32).toString("hex"),
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: "strict",
        secure: base.startsWith("https:"),
        maxAge: 4 * 3600000,
      },
    }),
  );
  const limit = (n: number) =>
    rateLimit({
      limit: n,
      windowMs: 60000,
      keyGenerator: () => "local",
      handler: (_, r) =>
        r.status(429).json({ message: "Too many attempts. Wait one minute." }),
    });
  app.get("/api/session", (q, r) => {
    const s: any = q.session;
    r.json({ csrf: (s.csrf ??= randomUUID()), signed: !!s.account });
  });
  app.use("/api", (q, r, next) => {
    if (
      q.method !== "GET" &&
      (!q.is("application/json") ||
        !q.get("x-csrf") ||
        q.get("x-csrf") !== (q.session as any).csrf)
    ) {
      r.status(403).json({ message: "Refresh to renew session" });
      return;
    }
    next();
  });
  app.post("/api/login", limit(20), async (q, r) => {
    const b = z
      .strictObject({
        name: z.string().regex(/^[a-z]{3,12}$/),
        password: z.string().max(64),
      })
      .parse(q.body);
    const u = await col("users").findOne({ name: b.name });
    if (!u || !(await bcrypt.compare(b.password, u.hash))) {
      r.status(401).json({ message: "Check demo credentials" });
      return;
    }
    q.session.regenerate(() => {
      const s: any = q.session;
      s.account = u.name;
      s.csrf = randomUUID();
      r.json({ csrf: s.csrf });
    });
  });
  app.post("/api/check", limit(12), async (q, r) => {
    const b = z
      .strictObject({ code: z.string().max(32), place: z.enum(places) })
      .parse(q.body);
    const { s } = await col("world").findOne({});
    const c = s.cases.find(
      (x: any) =>
        x.job?.code === b.code.trim().toUpperCase() &&
        x.place === b.place &&
        !x.collected &&
        valid(x.job, s.now),
    );
    if (c)
      try {
        authorize(s, c.job, c, s.now);
        const { alias, vehicle, from, until } = c.job;
        r.json({
          alias,
          vehicle,
          from,
          until,
          expires: c.job.expires,
          place: c.place,
        });
        return;
      } catch {
        /* fail closed */
      }
    r.status(404).json({ message: warning });
  });
  app.use("/api", async (q, r, next) => {
    const name = (q.session as any).account;
    if (name) r.locals.u = await col("users").findOne({ name });
    if (!r.locals.u) {
      r.status(401).json({ message: "Sign in first" });
      return;
    }
    next();
  });
  app.post("/api/logout", (q, r) =>
    q.session.destroy(() => r.clearCookie("park").json({ ok: true })),
  );
  app.get("/api/view", async (_, r) => r.json(await view(r.locals.u)));
  app.post("/api/do/:action", async (q, r) => {
    const a = q.params.action;
    if (!Object.hasOwn(schemas, a)) {
      r.sendStatus(404);
      return;
    }
    const result = await change(
      r.locals.u,
      a,
      schemas[a].parse(q.body),
      z.uuid().parse(q.get("idempotency-key")),
    );
    r.status(result.status).json(result);
  });
  app.use((_q, r) => r.status(404).send("Page not found"));
  app.use(
    (
      err: any,
      _q: express.Request,
      r: express.Response,
      _next: express.NextFunction,
    ) => {
      const bad =
        err instanceof z.ZodError || err.status === 400 || err.status === 413;
      r.status(bad ? 400 : err instanceof Denied ? err.status : 500).json({
        message: bad
          ? "Check required fields and values"
          : err instanceof Denied
            ? err.message
            : "Unable to save. Retry.",
      });
    },
  );
  return app;
}
