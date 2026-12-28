import { indicators, observed, trialSummary, schedule } from "./outcomes.ts";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import bcrypt from "bcryptjs";
import {
  people,
  register,
  initial,
  apply,
  Denied,
  state,
  normalize,
  facility,
  locate,
  day,
  ratio,
  valid,
  pauseReason,
  check,
  related,
} from "./domain.ts";
import { randomUUID } from "node:crypto";
export const col = (name: string) =>
  mongoose.connection.db!.collection<any>(name);
export async function database(mode: string, reset = false) {
  if (!["demo", "test", "story"].includes(mode))
    throw Error("Set MODE=demo for isolated demo");
  const demo = mode === "demo",
    name = "psk_" + mode;
  const dbPath = resolve(".data/demo");
  if (demo) mkdirSync(dbPath, { recursive: true });
  const repl = await MongoMemoryReplSet.create({
    binary: {
      version: process.env.MONGOMS_VERSION || "8.0.12",
      systemBinary: existsSync(".data/mongod")
        ? resolve(".data/mongod")
        : undefined,
    },
    instanceOpts: demo ? [{ dbPath, port: 27941, launchTimeout: 60000 }] : [],
    replSet: {
      // Let the app close its connection before the replica set shuts down.
      // The manager still owns the database process and its cleanup watcher.
      spawn: { detached: true, windowsHide: true },
      count: 1,
      storageEngine: "wiredTiger",
      args: [
        "--wiredTigerCacheSizeGB",
        "0.25",
        ...(process.platform === "win32" ? [] : ["--nounixsocket"]),
      ],
    },
  });
  await mongoose.connect(repl.getUri(name), { dbName: name });
  if (mongoose.connection.name !== name) throw Error("Unsafe database");
  if (reset && demo) await mongoose.connection.dropDatabase();
  for (const n of ["users", "events", "tickets", "claims", "world", "requests"])
    await mongoose.connection.db!.createCollection(n);
  await col("claims").createIndex({ facility: 1, number: 1 }, { unique: true });
  await col("requests").createIndex({ actor: 1, key: 1 }, { unique: true });
  if (!(await col("world").findOne({}))) {
    const hash = await bcrypt.hash("ParkDemo26!", 10);
    await mongoose.connection.transaction(async (session) => {
      const s = initial();
      await col("users").insertMany(
        people.map(([name, role]) => ({ name, role, hash })),
        { session },
      );
      await col("tickets").insertMany(register, { session });
      await col("claims").insertOne(
        { facility, number: "HR100", id: "QP-100" },
        { session },
      );
      await col("world").insertOne({ s, rev: 0 }, { session });
      await col("events").insertMany(
        [
          "Park cleanup · verified trip",
          "Nearby pickup missed · schedule review needed",
          "Park entrance cleared · site follow-up unknown",
        ].map((detail, i) => ({
          event: randomUUID(),
          at: s.now - [2, 1, 8][i] * day,
          actor: i ? "omar" : "hina",
          role: i ? "Coordinator" : "Auditor",
          id: ["QP-100", "QP-099", "QP-098"][i],
          action: "history",
          before: "Scheduled",
          after: ["Verified", "Missed", "Collected"][i],
          detail,
          evidence: ["HR100", "Route log", "Sample after"][i],
        })),
        { session },
      );
    });
  }
  // Add the second reviewer and new receipt fixtures when opening a v1 demo.
  if (!(await col("users").findOne({ name: "sadia" }))) {
    await col("users").insertOne({
      name: "sadia",
      role: "Auditor",
      hash: await bcrypt.hash("ParkDemo26!", 10),
    });
  }
  for (const ticket of register.slice(4)) {
    await col("tickets").updateOne(
      { number: ticket.number },
      { $setOnInsert: ticket },
      { upsert: true },
    );
  }
  return async () => {
    await mongoose.disconnect();
    await repl.stop({ doCleanup: !demo, force: false });
  };
}
export async function change(
  u: any,
  a: string,
  b: any,
  key: string,
  fail = false,
) {
  return mongoose.connection.transaction(async (session) => {
    const opt = { session };
    const { s } = await col("world").findOneAndUpdate(
      {},
      { $inc: { rev: 1 } },
      opt,
    );
    const prior = await col("requests").findOne({ actor: u.name, key }, opt);
    const payload = JSON.stringify([a, b]);
    if (prior) {
      check(prior.payload === payload, "Request key reused");
      return prior.response;
    }
    const prev =
      a === "report" ? related(s, b) : s.cases.find((c: any) => c.id === b.id);
    const statuses = new Map(s.cases.map((v: any) => [v.id, state(v)]));
    const before = state(prev),
      who = { actor: u.name, role: u.role },
      event = {
        event: randomUUID(),
        at: s.now,
        ...who,
        id: b.id || "New",
        action: a,
        before,
        after: before,
        detail: "",
        evidence: "",
      };
    let response;
    try {
      const q = { number: a === "ticket" ? normalize(b.number) : "", facility };
      const used = a === "ticket" && !!(await col("claims").findOne(q, opt));
      const { c, detail, evidence } = apply(
        s,
        u,
        a,
        b,
        a === "ticket" ? await col("tickets").findOne(q, opt) : null,
        used,
      );
      if (a === "ticket" && c.disposal === "Awaiting audit")
        await col("claims").insertOne({ ...q, id: c.id }, opt);
      if (a === "reject")
        await col("claims").deleteOne({ facility, number: evidence }, opt);
      // One load decision or a service pause can affect multiple cases.
      for (const x of s.cases) {
        if (x === c || !statuses.has(x.id) || statuses.get(x.id) === state(x))
          continue;
        await col("events").insertOne(
          {
            ...event,
            event: randomUUID(),
            at: s.now,
            id: x.id,
            before: statuses.get(x.id),
            after: state(x),
            detail,
            evidence,
          },
          opt,
        );
      }
      Object.assign(event, {
        id: c?.id ?? "Neighborhood",
        at: s.now,
        after: state(c),
        detail,
        evidence,
      });
      await col("world").updateOne({}, { $set: { s } }, opt);
      response = { status: 200, id: c?.id, message: detail || event.after };
    } catch (e) {
      if (!(e instanceof Denied)) throw e;
      event.action = "blocked " + a;
      event.detail = e.message;
      response = { status: e.status, message: e.message };
    }
    if (fail) throw Error("Rollback fixture");
    await col("events").insertOne(event, opt);
    await col("requests").insertOne(
      { actor: u.name, key, payload, response },
      opt,
    );
    return response;
  });
}
export function metrics(s: any) {
  const all = s.cases,
    done = all.filter((x: any) => x.collected),
    windows = all.flatMap((x: any) =>
      x.commitments.filter(
        (j: any) =>
          j.closed === "Missed" ||
          (x.collected && j.code === x.job.code) ||
          (!j.closed && j.until <= s.now),
      ),
    );
  const planned = all.flatMap((c: any) => [
    ...(c.baseline
      ? schedule(
          c.baseline,
          c.checks.filter((v: any) => v.cycle !== "Intervention"),
          s.now,
        )
      : []),
    ...(trialSummary(c, all, s.now)?.dates ?? []),
    ...(c.plan
      ? [
          {
            at: c.plan.due,
            record: c.checks.find((v: any) => v.slot === "Review"),
          },
        ]
      : []),
  ]);
  const checks = planned.filter((x: any) => x.at <= s.now);
  const known = all.flatMap((c: any) => c.checks);
  const week = known.filter((v: any) => v.slot === "7d");
  const count = (a: any[], f: any) => ratio(a.filter(f).length, a.length);
  return {
    ...indicators(all, s.now),
    "On time / due": ratio(
      done.filter((x: any) => x.collected.at < x.job.until).length,
      windows.length,
    ),
    "Verified / collected": count(
      done,
      (x: any) => x.disposal === "Verified" && !x.recheck?.flagged,
    ),
    "Separated / observed": count(
      done.filter((x: any) => x.collected.separated !== null),
      (x: any) => x.collected.separated,
    ),
    "Checked / due": count(checks, (x: any) => x.record),
    "Clean / observed": count(known, (x: any) => x.result === "Clean"),
    "Day 7 clean / seen": count(week, (x: any) => x.result === "Clean"),
    "Unknown checks": checks.filter((v: any) => !v.record).length,
    "Pending disposal": done.filter(
      (x: any) => x.disposal !== "Verified" || x.recheck?.flagged,
    ).length,
    "Unobserved handovers": done.filter(
      (x: any) => x.collected.separated === null,
    ).length,
    "Future checks": planned.filter((v: any) => v.at > s.now).length,
    "Overdue actions": all.filter((c: any) => {
      const x = c.trials?.at(-1);
      return x && !x.started && x.due <= s.now;
    }).length,
    "Unassessed handovers": s.participation
      ? s.participation.enrolled - s.participation.seen
      : "No data",
    "Opted in / invited": s.participation
      ? ratio(s.participation.enrolled, s.participation.invited)
      : "No data",
    "On time / observed homes": s.participation
      ? ratio(s.participation.onTime, s.participation.seen)
      : "No data",
  };
}
export async function view(u: any) {
  const { s } = await col("world").findOne({});
  const staff = ["Coordinator", "Auditor"].includes(u.role),
    worker = u.role === "Worker";
  const cases = s.cases
    .filter((c: any) => {
      try {
        locate(s, u, c.id);
        return true;
      } catch {
        return false;
      }
    })
    .map((c: any) => {
      const {
        id,
        place,
        material,
        pickup,
        disposal,
        site,
        job,
        baseline,
        checks,
        parent,
        child,
        hazard,
        hypothesis,
        plan,
        needsInspection,
      } = c;
      if (staff) {
        const safe = structuredClone(c);
        if (c.recheck?.flagged) safe.disposal = "Disputed";
        safe.environment = observed(c, s.now);
        safe.trial = trialSummary(c, s.cases, s.now);
        if (u.role === "Coordinator") {
          safe.reports = c.reports.map(
            ({ at, source, bags, material, evidence }: any) => ({
              at,
              source,
              bags,
              material,
              evidence,
            }),
          );
          safe.reviews = c.reviews.map((r: any) => ({
            type: r.type,
            outcome: r.outcome ? "Reviewed" : undefined,
          }));
          if (c.review) safe.review = { type: c.review.type };
        }
        for (const j of safe.commitments) delete j.code;
        if (
          safe.job &&
          (u.role === "Auditor" || safe.collected || s.now >= safe.job.expires)
        )
          delete safe.job.code;
        return safe;
      }
      if (worker)
        return {
          id,
          place,
          material,
          pickup,
          disposal,
          site,
          job: {
            ...job,
            code: !c.collected && valid(job, s.now) ? job.code : undefined,
          },
          claims: c.claims,
          collected: c.collected,
          review: !!c.review,
        };
      return {
        id,
        place,
        material,
        pickup,
        disposal: c.recheck?.flagged ? "Disputed" : disposal,
        site,
        baseline,
        checks: checks.map(({ slot, result, adjacent, at, cycle }: any) => ({
          slot,
          result,
          adjacent,
          at,
          cycle,
        })),
        environment: { status: observed(c, s.now).status },
        myOutcomes: c.reviews
          .filter((r: any) => r.by === u.name && r.outcome)
          .map((r: any) => r.outcome),
        parent,
        child,
        hazard,
        hypothesis,
        plan: plan && { due: plan.due },
        needsInspection,
        job: job && { from: job.from, until: job.until },
        reports: c.reports.filter((r: any) => r.by === u.name),
        review: !!c.review,
      };
    });
  const events = await col("events").find({}).sort({ $natural: -1 }).toArray();
  const ids = cases.map((c: any) => c.id);
  return {
    role: u.role,
    name: u.name,
    now: s.now,
    cases,
    pause: pauseReason(s),
    service: staff
      ? (s.service ?? initial().service)
      : { mode: s.service?.mode ?? "Partner available" },
    finance: staff ? s.budget : undefined,
    sample: staff ? s.participation : undefined,
    metrics: staff ? metrics(s) : undefined,
    register:
      u.role === "Auditor"
        ? await col("tickets").find({}).toArray()
        : undefined,
    outcomes: worker
      ? s.cases
          .filter((c: any) => c.job?.worker === u.name)
          .flatMap((c: any) =>
            c.reviews
              .map(
                (r: any) =>
                  r.outcome &&
                  (r.by === u.name ? r.outcome : "Concern reviewed privately"),
              )
              .filter(Boolean),
          )
      : [],
    suggestions:
      u.role === "Resident"
        ? s.cases
            .filter(
              (c: any) =>
                !c.baseline && !c.collected && !c.clearedWithoutPickup,
            )
            .map(({ id, place, created }: any) => ({ id, place, created }))
        : [],
    events: staff
      ? events.map((e) =>
          u.role === "Coordinator" &&
          ["resolve", "appeal", "concern", "report"].includes(
            e.action.replace(/^blocked /, ""),
          )
            ? {
                id: e.id,
                at: e.at,
                action: e.action,
                before: e.before,
                after: e.after,
                actor: "Private",
                role: "Private",
                detail: e.action.startsWith("blocked ")
                  ? "Private request declined"
                  : e.action === "report"
                    ? "Report recorded"
                    : e.action === "resolve"
                      ? "Review closed privately"
                      : "Private review opened",
              }
            : e,
        )
      : events
          .filter(
            (e) =>
              !e.action.startsWith("blocked") &&
              (ids.includes(e.id) || (!worker && e.action === "history")),
          )
          .map(({ id, at, action, after, detail }: any) => ({
            id,
            at,
            action,
            after,
            detail: ["history", "inspect"].includes(action)
              ? detail
              : undefined,
          })),
  };
}
