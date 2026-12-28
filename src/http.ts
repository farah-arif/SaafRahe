import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { digest, match, secret } from "./auth.ts";
import {
  accountName,
  command,
  ensure,
  hour,
  Issue,
  type Actor,
} from "./model.ts";
import type { Store } from "./store.ts";
import { agenda } from "./calendar.ts";
import { execute } from "./actions.ts";
import { detail, published, sites, tasks } from "./views.ts";

export function server(db: Store, origin: string, proxy?: string) {
  const url = new URL(origin);
  const secure = url.protocol === "https:";
  ensure(
    url.origin === origin &&
      (secure || url.hostname === "127.0.0.1" || url.hostname === "localhost"),
    "origin",
  );
  const cookie = secure ? "__Host-sr" : "sr";
  const app = express();
  app.disable("x-powered-by");
  app.disable("etag");
  app.set("trust proxy", false);
  if (proxy) {
    ensure(!["true", "*", "0.0.0.0/0", "::/0"].includes(proxy), "proxy");
    app.set("trust proxy", proxy);
  }
  const limiter = (limit: number) =>
    rateLimit({
      limit,
      windowMs: 60000,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      handler: (_q, r) => r.status(429).json({ error: "wait" }),
    });
  app.use((q, r, next) => {
    r.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
      "Permissions-Policy": "geolocation=(self), microphone=()",
      "Content-Security-Policy":
        "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'; img-src 'self' blob: data:",
      "Cache-Control": "private, no-store",
    });
    if (secure) r.set("Strict-Transport-Security", "max-age=31536000");
    if (q.method !== "GET" && q.method !== "HEAD") {
      ensure(
        q.is("application/json") &&
          q.get("Origin") === origin &&
          q.get("X-SaafRahe") === "1",
        "origin",
        403,
      );
    }
    next();
  });
  const phone = process.env.COMMITTEE_PHONE;
  if (phone) ensure(/^\+92[0-9]{9,10}$/.test(phone), "phone");
  app.get("/api/contact", (_q, r) => {
    r.json({ phone });
  });
  app.get("/health", async (_q, r) => {
    await db.db.command({ ping: 1 });
    r.json({ ok: true });
  });
  app.use(express.static("dist", { cacheControl: false }));
  const page = (q: Request) =>
    z.coerce
      .number()
      .int()
      .min(0)
      .max(10000)
      .parse(q.query.page ?? 0);
  app.get("/api/public", limiter(100), async (q, r) => {
    r.json(await sites(db, page(q), true));
  });
  app.get("/api/public/:id", limiter(90), async (q, r) => {
    r.json(await published(db, z.uuid().parse(q.params.id)));
  });
  app.post(
    "/api/check",
    limiter(12),
    express.json({ limit: "2kb" }),
    async (q, r) => {
      const b = z
        .strictObject({ code: z.string().trim().max(32).toUpperCase() })
        .parse(q.body);
      const now = Date.now();
      const c = await db.cases.findOne({
        active: true,
        hazard: false,
        status: "assigned",
        "job.code": b.code,
        "job.start": { $lte: now },
        "job.end": { $gt: now },
      });
      ensure(
        c?.job &&
          (await db.users.findOne({ _id: c.job.worker, disabled: false })),
        "noMatch",
        404,
      );
      const s = await db.sites.findOne({ _id: c.site });
      r.json({
        place: s?.name,
        area: s?.area,
        vehicle: c.job.vehicle,
        end: c.job.end,
      });
    },
  );
  const options = {
    secure,
    httpOnly: true,
    sameSite: "strict" as const,
    path: "/",
  };
  const token = (q: Request) =>
    q.headers.cookie
      ?.split(/;\s*/)
      .find((v) => v.startsWith(cookie + "="))
      ?.slice(cookie.length + 1);
  let hashing = 0;
  app.post(
    "/api/login",
    limiter(20),
    express.json({ limit: "2kb" }),
    async (q, r) => {
      const { name, password } = z
        .strictObject({
          name: accountName,
          password: z.string().min(1).max(128),
        })
        .parse(q.body);
      const account = await db.users.findOne({ _id: name });
      ensure(hashing < 4, "wait", 429);
      hashing++;
      try {
        ensure(
          (await match(password, account?.hash)) &&
            account &&
            !account.disabled,
          "login",
          401,
        );
      } finally {
        hashing--;
      }
      const raw = secret(),
        previous = token(q);
      if (previous) await db.sessions.deleteOne({ _id: digest(previous) });
      await db.sessions.insertOne({
        _id: digest(raw),
        account: name,
        expires: new Date(Date.now() + 4 * hour),
      });
      r.cookie(cookie, raw, { ...options, maxAge: 4 * hour }).json({
        name,
        role: account.role,
      });
    },
  );
  const user = (r: Response) => r.locals.user as Actor;
  app.use("/api", async (q, r, next) => {
    const raw = token(q);
    const ses =
      raw &&
      (await db.sessions.findOne({
        _id: digest(raw),
        expires: { $gt: new Date() },
      }));
    const account =
      ses && (await db.users.findOne({ _id: ses.account, disabled: false }));
    ensure(account, "session", 401);
    r.locals.user = { name: account.name, role: account.role };
    next();
  });
  app.get("/api/me", (_q, r) => {
    r.json(user(r));
  });
  app.post("/api/logout", async (q, r) => {
    await db.sessions.deleteOne({ _id: digest(token(q)!) });
    r.clearCookie(cookie, options).json({ ok: true });
  });
  app.get("/api/sites", async (q, r) => {
    r.json(await sites(db, page(q)));
  });
  app.get("/api/agenda", async (q, r) => {
    ensure(["auditor", "coordinator"].includes(user(r).role), "forbidden", 403);
    r.json(await agenda(db, page(q)));
  });
  app.get("/api/tasks", async (q, r) => {
    r.json(await tasks(db, user(r), page(q)));
  });
  app.get("/api/sites/:id", async (q, r) => {
    r.json(await detail(db, user(r), z.uuid().parse(q.params.id), page(q)));
  });
  app.get("/api/photos/:id", async (q, r) => {
    const u = user(r);
    ensure(u.role === "auditor", "forbidden", 403);
    const row = await db.photos.findOne({
      _id: z.uuid().parse(q.params.id),
      expires: { $gt: new Date() },
    });
    ensure(row, "missing", 404);
    r.type("image/jpeg").send(Buffer.from(row.data.buffer));
  });
  const writeLimit = rateLimit({
    windowMs: 60000,
    limit: 60,
    keyGenerator: (_q, r) => user(r).name,
    handler: (_q, r) => r.status(429).json({ error: "wait" }),
  });
  app.post(
    "/api/actions",
    writeLimit,
    express.json({ limit: "1150kb", inflate: false }),
    async (q, r) => {
      const b = command.parse(q.body);
      r.json(
        await execute(db, user(r), b, z.uuid().parse(q.get("Idempotency-Key"))),
      );
    },
  );
  app.use((_q, r) => {
    r.status(404).json({ error: "missing" });
  });
  app.use((e: unknown, _q: Request, r: Response, _n: NextFunction) => {
    if (e instanceof Issue) r.status(e.status).json({ error: e.message });
    else if (
      e instanceof z.ZodError ||
      e instanceof SyntaxError ||
      (e &&
        typeof e === "object" &&
        "status" in e &&
        [400, 413, 415].includes(Number(e.status)))
    )
      r.status(400).json({ error: "invalid" });
    else {
      console.error(
        "API request failed",
        e instanceof Error ? e.name : "unknown",
      );
      r.status(500).json({ error: "retry" });
    }
  });
  return app;
}
