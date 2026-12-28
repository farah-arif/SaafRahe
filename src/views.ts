import {
  day,
  midnight,
  localDay,
  ensure,
  type Actor,
  type Visit,
  type Case,
} from "./model.ts";
import { summary, type Reading } from "./outcomes.ts";
import type { Store } from "./store.ts";
const limit = 10;
export async function sites(db: Store, page: number, pub = false) {
  const rows = await db.sites
    .find(pub ? { published: true } : {})
    .sort({ _id: 1 })
    .skip(page * limit)
    .limit(limit + 1)
    .toArray();
  return {
    more: rows.length > limit,
    items: rows
      .slice(0, limit)
      .map(({ _id, name, area, nearby }) => ({ _id, name, area, nearby })),
  };
}
async function lastCases(db: Store, site: string) {
  const [c, closed] = await Promise.all([
    db.cases.findOne({ site, active: true }),
    db.cases.findOne({ site, active: false }, { sort: { closed: -1 } }),
  ]);
  return { c, closed };
}
async function measures(db: Store, site: string, now: number, closed?: number) {
  const trial = await db.trials.findOne(
    { site, stage: "live" },
    { sort: { started: -1 } },
  );
  const starts = trial?.started;
  // Bounded windows. Stream daily buckets from Mongo, never send the raw history to the phone.
  const windows = [{ at: { $gte: midnight(localDay(now) - 28), $lte: now } }];
  if (starts)
    windows.push({ at: { $gte: starts - 15 * day, $lte: starts + 15 * day } });
  const anchor = Math.max(starts ?? 0, closed ?? 0);
  if (anchor) windows.push({ at: { $gte: anchor, $lte: anchor + 91 * day } });
  const rows = await db.visits
    .aggregate<Reading>([
      { $match: { site, $or: windows } },
      {
        $group: {
          _id: {
            source: "$source",
            date: { $floor: { $divide: [{ $add: ["$at", 18000000] }, day] } },
            main: "$main",
            near: "$near",
          },
          at: { $min: "$at" },
        },
      },
      {
        $project: {
          _id: 0,
          at: 1,
          site: { $literal: site },
          source: "$_id.source",
          main: "$_id.main",
          near: "$_id.near",
        },
      },
    ])
    .toArray();
  return summary(site, rows, now, starts, closed);
}
export async function published(db: Store, site: string) {
  const s = await db.sites.findOne({ _id: site, published: true });
  ensure(s, "missing", 404);
  const { closed, c } = await lastCases(db, site);
  const { recent, compare, firstWaste } = await measures(
    db,
    site,
    Date.now(),
    closed?.closed,
  );
  return {
    name: s.name,
    area: s.area,
    nearby: s.nearby,
    open: !!c,
    recent,
    compare,
    firstWaste,
  };
}
function safeCase(c: Case | null, u: Actor) {
  if (!c) return null;
  const {
    _id,
    revision,
    opened,
    status,
    due,
    reports,
    hazard,
    parent,
    closed,
    assigned,
    job,
    route,
    authority,
    reference,
    lastContact,
    contactResult,
  } = c;
  const staff = ["auditor", "coordinator"].includes(u.role);
  const own = u.role === "worker" && assigned === u.name;
  return {
    _id,
    revision,
    opened,
    status,
    due,
    reports,
    hazard,
    parent,
    closed,
    own,
    service: staff
      ? { assigned, route, authority, reference, lastContact, contactResult }
      : undefined,
    job:
      job && (own || staff)
        ? {
            start: job.start,
            end: job.end,
            vehicle: job.vehicle,
            worker: assigned,
            permit: job.permit,
            code:
              (own || u.role === "coordinator") && job.end > Date.now()
                ? job.code
                : undefined,
          }
        : undefined,
  };
}
export async function detail(db: Store, u: Actor, site: string, page: number) {
  const s = await db.sites.findOne({ _id: site });
  ensure(s, "missing", 404);
  const auditor = u.role === "auditor",
    staff = auditor || u.role === "coordinator";
  const { closed, c } = await lastCases(db, site);
  const now = Date.now();
  const [metrics, visits, trial, events, tickets, lastAudit, sampled] =
    await Promise.all([
      measures(db, site, now, closed?.closed),
      db.visits
        .find({ site })
        .sort({ at: -1, _id: -1 })
        .skip(limit * page)
        .limit(limit + 1)
        .toArray(),
      staff ? db.trials.findOne({ site }, { sort: { at: -1 } }) : null,
      staff
        ? db.events
            .find({
              site,
              ...(auditor
                ? {}
                : { action: { $nin: ["review", "resolve", "withdraw"] } }),
            })
            .sort({ at: -1, _id: -1 })
            .skip(limit * page)
            .limit(limit + 1)
            .toArray()
        : [],
      u.role === "coordinator"
        ? []
        : db.reviews
            .find(auditor ? { site } : { site, by: u.name })
            .sort({ at: -1, _id: -1 })
            .skip(limit * page)
            .limit(limit + 1)
            .toArray(),
      db.visits.findOne({ site, source: "audit" }, { sort: { at: -1 } }),
      db.visits.findOne({ site, sample: true }, { sort: { at: -1 } }),
    ]);
  const { name, area, nearby, schedule, published, point, _id } = s;
  return {
    site: { name, area, nearby, schedule, published, located: !!point, _id },
    now,
    metrics,
    active: safeCase(c, u),
    previous: safeCase(closed, u),
    trial,
    spot: staff && !!sampled && sampled.at > (lastAudit?.at ?? 0),
    more: [events, visits, tickets].some((a) => a.length > limit),
    visits: visits
      .slice(0, limit)
      .map(
        ({
          _id,
          at,
          main,
          near,
          source,
          channel,
          photo,
          proximity,
        }: Visit) => ({
          _id,
          at,
          main,
          near,
          source,
          channel,
          proximity: auditor ? proximity : undefined,
          photo: auditor ? photo : undefined,
        }),
      ),
    events: events
      .slice(0, limit)
      .map(({ _id, action, at, detail, caseId, photo }) => ({
        _id,
        at,
        action,
        caseId,
        detail,
        photo: auditor ? photo : undefined,
      })),
    tickets: tickets
      .slice(0, limit)
      .map(({ _id, caseId, at, reason, outcome }) => ({
        _id,
        caseId,
        at,
        reason,
        outcome,
      })),
  };
}
export async function tasks(db: Store, u: Actor, page: number) {
  const rows = await db.cases
    .find({
      active: true,
      ...(u.role === "worker" ? { assigned: u.name } : {}),
    })
    .sort({ due: 1, _id: 1 })
    .skip(limit * page)
    .limit(limit + 1)
    .toArray();
  const labels = await db.sites
    .find({ _id: { $in: rows.map((c) => c.site) } })
    .toArray();
  return {
    more: rows.length > limit,
    items: rows
      .slice(0, limit)
      .map((c) => ({
        site: c.site,
        name: labels.find((s) => s._id === c.site)?.name,
        due: c.due,
        status: c.status,
      })),
  };
}
export type Detail = Awaited<ReturnType<typeof detail>>;
export type Directory = Awaited<ReturnType<typeof sites>>;
export type Published = Awaited<ReturnType<typeof published>>;
export type Tasks = Awaited<ReturnType<typeof tasks>>;
