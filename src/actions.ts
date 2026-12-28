import { randomUUID as uuid, randomBytes, randomInt } from "node:crypto";
import { Binary, MongoServerError, type ClientSession } from "mongodb";
import { digest } from "./auth.ts";
import { observe, plan } from "./calendar.ts";
import { wash, band } from "./evidence.ts";
import {
  ensure,
  Issue,
  day,
  hour,
  clear,
  dirty,
  localDay,
  type Case,
  type Actor,
  type Site,
  type Input,
  type Command,
  type Event,
  type Role,
  type Visit,
} from "./model.ts";
import type { Store, Reply } from "./store.ts";

type Context = {
  db: Store;
  user: Actor;
  site: Site;
  session: ClientSession;
  now: number;
  event: Event;
  reply: Reply;
  photo?: string;
};
function allow(user: Actor, ...roles: Role[]) {
  ensure(roles.includes(user.role), "forbidden", 403);
}
function invalidate(c: Case) {
  delete c.job;
}
function hold(c: Case, t: number) {
  c.hazard = true;
  c.status = "hold";
  c.due = t;
  invalidate(c);
}
function current(
  c: Case | null,
  b: { caseId: string; revision: string },
): asserts c is Case {
  ensure(c && c._id === b.caseId && c.revision === b.revision);
}
async function record(
  x: Context,
  b: Input<"audit" | "observe">,
  c: Case | null,
) {
  const { db, user, now, site, event, session, photo, reply } = x;
  const opts = { session };
  const audit = b.action === "audit";
  if (audit) {
    allow(user, "auditor");
    ensure(b.revision === (c?.revision ?? null));
    if (c?.hazard)
      ensure(
        b.specialistRef && c.authority === "specialist" && c.reference,
        "specialist",
      );
    if (b.specialistRef) event.detail = b.specialistRef;
  } else {
    allow(user, "coordinator", "resident");
    ensure(
      (user.role === "resident") === (b.channel === "app"),
      "channel",
      403,
    );
    ensure(!b.hazard || dirty(b), "invalid", 400);
  }
  ensure(b.main !== "unknown" || b.near !== "unknown", "invalid", 400);
  const newCase = !c && dirty(b);
  if (newCase) {
    const prior = await db.cases.findOne(
      { site: site._id, active: false },
      { session, sort: { closed: -1 } },
    );
    c = {
      _id: uuid(),
      site: site._id,
      active: true,
      parent: prior?._id,
      opened: now,
      last: now,
      revision: uuid(),
      status: "open",
      due: now + 4 * hour,
      hazard: false,
      reports: 0,
    };
  }
  const sample = !audit && (randomInt(4) === 0 || (!dirty(b) && !!c));
  const row: Visit = {
    _id: uuid(),
    site: site._id,
    at: now,
    main: b.main,
    near: b.near,
    source: audit ? "audit" : "community",
    channel: audit ? "app" : b.channel,
    proximity: band(site, b.gps),
    photo,
    caseId: c?._id,
    sample,
  };
  if (c) {
    event.caseId = reply.caseId = c._id;
    c.last = now;
    c.revision = uuid();
    if (!audit) {
      c.reports++;
      if (b.hazard) hold(c, now);
      else if (!c.hazard && (clear(b) || c.status === "toCheck"))
        c.due = Math.min(c.due, now + 4 * hour);
    } else if (clear(b)) {
      await plan(db, session, site._id, c._id, "cleanup", now);
      c.active = false;
      c.closed = now;
      c.status = "closed";
      c.hazard = false;
      invalidate(c);
    } else if (dirty(b) && !c.hazard && c.status === "toCheck") {
      c.status = "open";
      c.due = now;
    }
    if (newCase) await db.cases.insertOne(c, opts);
    else await db.cases.replaceOne({ _id: c._id }, c, opts);
  }
  await observe(db, session, row);
  await db.visits.insertOne(row, opts);
}

async function service(
  x: Context,
  b: Input<"refer" | "assign" | "work">,
  c: Case | null,
) {
  const { user, db, now, session, event, reply } = x;
  current(c, b);
  if (b.action === "refer") {
    allow(user, "coordinator");
    ensure(!c.hazard || b.authority === "specialist", "specialist");
    ensure(b.result === "noAnswer" || b.reference, "reference", 400);
    if (c.authority !== b.authority) delete c.reference;
    c.authority = b.authority;
    c.route = b.route;
    c.lastContact = now;
    c.contactResult = b.result;
    if (b.reference) c.reference = b.reference;
    event.detail = [b.authority, b.result, b.reference, b.route]
      .filter(Boolean)
      .join(" · ");
    if (b.result === "claimedClear") invalidate(c);
    c.status = c.hazard
      ? "hold"
      : c.job
        ? "assigned"
        : b.result === "claimedClear"
          ? "toCheck"
          : "referred";
    c.due = now + (c.hazard ? 1 : b.result === "filed" ? 24 : 4) * hour;
  } else if (b.action === "assign") {
    allow(user, "coordinator");
    ensure(
      !c.hazard && (!c.job || c.job.end <= now) && c.status !== "toCheck",
      "hold",
    );
    ensure(c.route && c.reference && c.authority === "operator", "permit");
    ensure(
      b.starts >= now - 5 * 60 * 1000 && b.starts <= now + 7 * day,
      "time",
      400,
    );
    ensure(
      await db.users.findOne(
        { _id: b.worker, role: "worker", disabled: false },
        { session },
      ),
      "worker",
      400,
    );
    c.job = {
      worker: b.worker,
      vehicle: b.vehicle,
      permit: b.permit,
      start: b.starts,
      end: b.starts + 2 * hour,
      code: randomBytes(6).toString("hex").toUpperCase(),
    };
    c.assigned = b.worker;
    c.status = "assigned";
    c.due = c.job.end;
  } else {
    allow(user, "worker");
    ensure(c.job && c.job.worker === user.name && !c.hazard, "forbidden", 403);
    if (b.result === "collected")
      ensure(now >= c.job.start && now < c.job.end, "time");
    if (b.result === "unsafe") hold(c, now);
    else {
      c.status = b.result === "declined" ? "open" : "toCheck";
      c.due = now;
    }
    event.detail = b.result;
    invalidate(c);
  }
  c.last = now;
  c.revision = uuid();
  event.caseId = reply.caseId = c._id;
  await db.cases.replaceOne({ _id: c._id }, c, { session });
}

async function improve(
  x: Context,
  b: Input<"propose" | "decide" | "implement">,
  c: Case | null,
) {
  const { db, site, user, now, session } = x;
  const prior = await db.trials.findOne(
    { site: site._id },
    { session, sort: { at: -1 } },
  );
  if (b.action === "propose") {
    allow(user, "coordinator");
    ensure(
      !prior ||
        prior.stage === "rejected" ||
        (prior.stage === "live" &&
          localDay(now) - localDay(prior.started!) > 90),
      "trial",
    );
    ensure(
      await db.visits.findOne({ site: b.site, source: "audit" }, { session }),
      "baseline",
    );
    const { action: _, ...fields } = b;
    await db.trials.insertOne(
      { ...fields, _id: uuid(), stage: "proposed", at: now },
      { session },
    );
  } else {
    ensure(prior && prior._id === b.trial);
    if (b.action === "decide") {
      allow(user, "auditor");
      ensure(prior.stage === "proposed");
      await db.trials.updateOne(
        { _id: b.trial },
        {
          $set: { stage: b.accept ? "approved" : "rejected", reason: b.reason },
        },
        { session },
      );
    } else {
      allow(user, "coordinator");
      ensure(prior.stage === "approved" && !c?.hazard);
      await plan(db, session, site._id, b.trial, "change", now);
      await db.trials.updateOne(
        { _id: b.trial },
        {
          $set: {
            stage: "live",
            started: now,
            done: b.done,
            expense: b.expense,
          },
        },
        { session },
      );
    }
  }
}
async function dispatch(x: Context, b: Command) {
  const { db, site, user, reply, now, event, session } = x;
  const opts = { session };
  switch (b.action) {
    case "site":
      allow(user, "coordinator");
      ensure(b.name.toLowerCase() !== b.nearby.toLowerCase(), "pair", 400);
      await db.sites.insertOne(site, opts);
      return;
    case "publish":
      allow(user, "coordinator");
      await db.sites.updateOne(
        { _id: b.site },
        { $set: { published: b.enabled } },
        opts,
      );
      event.detail = b.enabled ? "published" : "hidden";
      return;
    case "withdraw": {
      allow(user, "auditor");
      const removed = await db.photos.deleteOne(
        { _id: b.photo, site: b.site },
        opts,
      );
      ensure(removed.deletedCount);
      return;
    }
    case "review": {
      allow(user, "worker", "resident");
      const own = await db.cases.findOne({ _id: b.caseId, site: b.site }, opts);
      ensure(
        own && (user.role === "resident" || own.assigned === user.name),
        "forbidden",
        403,
      );
      const _id = uuid();
      await db.reviews.insertOne(
        {
          _id,
          by: user.name,
          site: b.site,
          caseId: b.caseId,
          reason: b.reason,
          at: now,
        },
        opts,
      );
      reply.ticket = _id;
      return;
    }
    case "resolve": {
      allow(user, "auditor");
      const r = await db.reviews.updateOne(
        {
          _id: b.ticket,
          site: b.site,
          by: { $ne: user.name },
          outcome: { $exists: false },
        },
        { $set: { outcome: b.outcome } },
        opts,
      );
      ensure(r.modifiedCount);
      return;
    }
  }
  const c = await db.cases.findOne({ site: b.site, active: true }, opts);
  switch (b.action) {
    case "observe":
    case "audit":
      return record(x, b, c);
    case "assign":
    case "work":
    case "refer":
      return service(x, b, c);
    case "propose":
    case "decide":
    case "implement":
      return improve(x, b, c);
  }
}

// Serialize only a single hotspot in this process. Partial unique indexes and
// transactions remain authoritative across processes and after restarts.
const queue = new Map<string, Promise<unknown>>();
async function sequential<T>(key: string, fn: () => Promise<T>) {
  const prior = queue.get(key) ?? Promise.resolve();
  const next = prior.catch(() => undefined).then(fn);
  queue.set(key, next);
  try {
    return await next;
  } finally {
    if (queue.get(key) === next) queue.delete(key);
  }
}
export async function execute(db: Store, user: Actor, b: Command, key: string) {
  const siteId = b.action === "site" ? uuid() : b.site;
  const token = digest(user.name + "|" + key),
    fingerprint = digest(JSON.stringify(b));
  const image =
    "image" in b && b.image ? await wash(b.image, b.consent) : undefined;
  return sequential(siteId, async () => {
    for (let retry = 0; retry < 4; retry++) {
      try {
        return await db.client.withSession((session) =>
          session.withTransaction(
            async () => {
              const now = Date.now();
              const prior = await db.requests.findOne(
                { _id: token },
                { session },
              );
              if (prior) {
                ensure(prior.fingerprint === fingerprint, "key");
                return prior.reply;
              }
              const site: Site | null =
                b.action === "site"
                  ? {
                      _id: siteId,
                      created: now,
                      published: false,
                      name: b.name,
                      area: b.area,
                      nearby: b.nearby,
                      schedule: b.schedule,
                      point: b.point,
                    }
                  : await db.sites.findOne({ _id: siteId }, { session });
              ensure(site, "missing", 404);
              // Serialize writes touching this site even if two server processes overlap.
              if (b.action !== "site")
                await db.sites.updateOne(
                  { _id: siteId },
                  { $inc: { version: 1 } },
                  { session },
                );
              const reply: Reply = { site: siteId };
              const photo = image ? uuid() : undefined;
              const event: Event = {
                _id: uuid(),
                site: siteId,
                action: b.action,
                by: user.name,
                at: now,
                photo,
              };
              await dispatch(
                { db, site, user, now, event, reply, session, photo },
                b,
              );
              if (photo && image)
                await db.photos.insertOne(
                  {
                    _id: photo,
                    site: siteId,
                    by: user.name,
                    data: new Binary(image),
                    expires: new Date(now + 30 * day),
                  },
                  { session },
                );
              await db.events.insertOne(event, { session });
              await db.requests.insertOne(
                {
                  _id: token,
                  fingerprint,
                  reply,
                  expires: new Date(now + 7 * day),
                },
                { session },
              );
              return reply;
            },
            {
              readConcern: { level: "snapshot" },
              writeConcern: { w: "majority" },
            },
          ),
        );
      } catch (err) {
        if (!(err instanceof MongoServerError) || err.code !== 11000) throw err;
        if (retry === 3) throw new Issue("duplicate");
      }
    }
    throw new Issue("retry");
  });
}
