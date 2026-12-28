import { test, before, after } from "node:test";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import sharp from "sharp";
import {
  fixture,
  resident,
  auditor,
  coordinator,
  worker,
  pair,
  report,
  password,
} from "./fixture.ts";
import type { Detail } from "../src/views.ts";
import { execute } from "../src/actions.ts";
import { day, type Actor } from "../src/model.ts";
import { provision } from "../src/auth.ts";
let f: Awaited<ReturnType<typeof fixture>>,
  site: string,
  login: Record<string, string> = {};
before(async () => {
  f = await fixture();
  site = f.site;
  for (const u of [resident, coordinator, auditor, worker])
    login[u.name] = await f.login(u);
});
after(async () => {
  await f?.close();
});
const get = async (u: Actor, p = 0): Promise<Detail> =>
  (await (
    await f.send("sites/" + site + "?page=" + p, undefined, login[u.name])
  ).json()) as Detail;
async function act(u: Actor, fields: object, status = 200, key = randomUUID()) {
  const r = await f.send(
    "actions",
    { site, ...fields },
    login[u.name],
    undefined,
    key,
  );
  const body = (await r.json()) as {
    caseId: string;
    ticket: string;
    error: string;
  };
  assert.equal(r.status, status, JSON.stringify(body));
  return body;
}
const ref = async () => {
  const c = (await get(coordinator)).active!;
  return { caseId: c._id, revision: c.revision };
};
const inspect = async (extra: object = {}, status = 200) =>
  act(
    auditor,
    {
      action: "audit",
      revision: (await ref()).revision,
      main: "clear",
      near: "clear",
      ...extra,
    },
    status,
  );
test("anonymous, role and cross-origin protections", async () => {
  assert.equal((await f.send("sites")).status, 401);
  assert.equal(
    (
      await f.send(
        "actions",
        report,
        login[resident.name],
        undefined,
        randomUUID(),
        "https://unrelated.example",
      )
    ).status,
    403,
  );
  await act(resident, { action: "publish", enabled: true }, 403);
  await act(resident, { ...report, role: "auditor" }, 400);
  assert.equal((await f.send("public/" + site)).status, 404);
});
test("one IP cannot exhaust another login or door check bucket", async () => {
  for (const path of ["login", "check"]) {
    const count = path === "login" ? 20 : 12;
    for (let i = 0; i < count; i++)
      assert.equal((await f.send(path, {}, "", "192.0.2.4")).status, 400);
    assert.equal((await f.send(path, {}, "", "192.0.2.4")).status, 429);
  }
  assert.ok(await f.login(resident, "192.0.2.5"));
  assert.equal(
    (await f.send("check", { code: "unknown" }, "", "192.0.2.5")).status,
    404,
  );
  assert.equal(
    (await f.send("login", { name: "nobody", password }, "", "192.0.2.6"))
      .status,
    401,
  );
});
test("idempotency and grouping beyond 27 hours, including a concurrent retry", async () => {
  const key = randomUUID();
  const [a, b] = await Promise.all([
    act(resident, report, 200, key),
    act(resident, report, 200, key),
  ]);
  assert.deepEqual(a, b);
  await act(resident, { ...report, near: "clear" }, 409, key);
  await f.db.cases.updateOne(
    { site },
    { $set: { opened: Date.now() - 27 * 3600000 } },
  );
  const other = await act(coordinator, { ...report, channel: "phone" });
  assert.equal(other.caseId, a.caseId);
  assert.equal((await get(resident)).active?.reports, 2);
  assert.equal(await f.db.cases.countDocuments({ site }), 1);
});
test("no address, photo, identity, EXIF or precise location exposed to coordinator", async () => {
  const image = (
    await sharp({
      create: { width: 64, height: 64, channels: 3, background: "red" },
    })
      .withMetadata()
      .jpeg()
      .toBuffer()
  ).toString("base64");
  await act(resident, {
    ...report,
    gps: { lat: 24.9103812, lon: 67.04, accuracy: 10 },
    image,
    consent: true,
  });
  const v = (await get(auditor)).visits[0];
  assert.equal(v.proximity, "near");
  assert.ok(v.photo);
  const c = JSON.stringify(await get(coordinator));
  assert.ok(!c.includes(v.photo));
  assert.ok(!c.includes(resident.name));
  assert.equal(
    (await f.send("photos/" + v.photo, undefined, login[coordinator.name]))
      .status,
    403,
  );
  const pic = await f.send("photos/" + v.photo, undefined, login[auditor.name]);
  assert.equal(pic.status, 200);
  assert.equal(
    (await sharp(Buffer.from(await pic.arrayBuffer())).metadata()).exif,
    undefined,
  );
  assert.doesNotMatch(
    JSON.stringify(await f.db.visits.findOne({ _id: v._id })),
    /24.9103812/,
  );
  await act(auditor, { action: "withdraw", photo: v.photo });
  assert.equal(
    (await f.send("photos/" + v.photo, undefined, login[auditor.name])).status,
    404,
  );
});
test("unanswered contact tracked, missing reference refused, stale clear cannot win", async () => {
  const k = await ref();
  await act(coordinator, {
    ...k,
    action: "refer",
    authority: "SSWMB",
    route: "missed",
    result: "noAnswer",
  });
  await act(
    coordinator,
    {
      ...(await ref()),
      action: "refer",
      authority: "SSWMB",
      route: "missed",
      result: "filed",
    },
    400,
  );
  await act(coordinator, {
    ...(await ref()),
    action: "refer",
    authority: "SSWMB",
    route: "missed",
    result: "claimedClear",
    reference: "SS-102",
  });
  assert.equal((await get(resident)).active?.status, "toCheck");
  await act(resident, report);
  await act(
    auditor,
    { action: "audit", revision: k.revision, main: "clear", near: "clear" },
    409,
  );
  await act(resident, { ...report, main: "clear", near: "clear" });
  assert.ok((await get(auditor)).spot);
  assert.ok((await get(resident)).active);
  await inspect({ near: "waste" });
  assert.ok((await get(auditor)).active);
});
test("auditor closure, linked return, no second site contamination", async () => {
  const c = await ref();
  await inspect();
  assert.equal((await get(resident)).active, null);
  const { site: other } = await execute(
    f.db,
    coordinator,
    { ...pair, name: "Market" },
    randomUUID(),
  );
  await execute(f.db, resident, { ...report, site: other }, randomUUID());
  assert.equal((await get(resident)).active, null);
  await act(resident, report);
  assert.equal((await get(auditor)).active?.parent, c.caseId);
  assert.equal(await f.db.cases.countDocuments({ site, active: true }), 1);
});
test("independent plan gate and time-scoped measurements", async () => {
  await act(coordinator, {
    action: "propose",
    cause: "timing",
    route: "missed",
    evidence: "Late route logs",
    alternative: "Bin overflow",
    change: "Try earlier pickups",
  });
  const trial = (await get(auditor)).trial!._id;
  await act(
    coordinator,
    { action: "implement", trial, expense: 400, done: "Shifted window" },
    409,
  );
  await act(auditor, {
    action: "decide",
    trial,
    accept: true,
    reason: "Route logs checked",
  });
  await act(coordinator, {
    action: "implement",
    trial,
    expense: 400,
    done: "Shifted window",
  });
  assert.equal((await get(resident)).metrics.compare?.after.length, 0);
  await f.db.trials.updateOne(
    { _id: trial },
    { $set: { started: Date.now() - 4 * day } },
  );
  const row = {
    main: "clear",
    near: "clear",
    channel: "app",
    source: "audit",
    sample: false,
  } as const;
  await f.db.visits.insertMany(
    [-5, -3, -2].map((n) => ({
      ...row,
      _id: randomUUID(),
      at: Date.now() + n * day,
      site,
    })),
  );
  const d = await get(auditor);
  assert.equal(d.metrics.compare?.after.good, 2);
  assert.equal(d.metrics.compare?.before.good, 1);
});
test("operator assignment, time-limited check and restricted private appeals including denials", async () => {
  const fields = {
    action: "assign",
    worker: worker.name,
    vehicle: "Truck A",
    permit: "TEST-01",
    starts: Date.now(),
  };
  await act(coordinator, { ...fields, ...(await ref()) }, 409);
  await act(coordinator, {
    ...(await ref()),
    action: "refer",
    authority: "operator",
    route: "late",
    result: "filed",
    reference: "OP-01",
  });
  await act(coordinator, { ...fields, ...(await ref()) });
  const code = (await get(worker)).active!.job!.code;
  assert.ok(code);
  assert.equal((await f.send("check", { code })).status, 200);
  const fields2 = {
    action: "review",
    caseId: (await ref()).caseId,
    reason: "Keep this message private",
  };
  const r = await act(worker, fields2);
  await act(resident, fields2);
  await act(coordinator, fields2, 403);
  await act(worker, { ...fields2, caseId: randomUUID() }, 403);
  await act(auditor, {
    action: "resolve",
    ticket: r.ticket,
    outcome: "Reviewed in confidence",
  });
  const see = JSON.stringify(await get(coordinator));
  assert.doesNotMatch(
    see,
    /Keep this message|Reviewed in confidence|neighbour|"review"|"resolve"/,
  );
  assert.equal(
    (await get(worker)).tickets[0].outcome,
    "Reviewed in confidence",
  );
  assert.equal((await get(resident)).tickets[0].outcome, undefined);
  await act(worker, { action: "work", ...(await ref()), result: "collected" });
  assert.equal((await f.send("check", { code })).status, 404);
  assert.equal((await get(coordinator)).active?.status, "toCheck");
});
test("safety hold survives reports, dispatch and clearance require proper escalation", async () => {
  await act(resident, { ...report, hazard: true });
  await act(
    coordinator,
    {
      ...(await ref()),
      action: "assign",
      worker: worker.name,
      vehicle: "Truck A",
      permit: "TEST-01",
      starts: Date.now(),
    },
    409,
  );
  await inspect({}, 409);
  await act(coordinator, {
    ...(await ref()),
    action: "refer",
    authority: "specialist",
    route: "unconfirmed",
    result: "filed",
    reference: "SPEC-19",
  });
  await inspect({}, 409);
  await inspect({ specialistRef: "SAFE-12" });
  assert.equal((await get(resident)).active, null);
});
test("publication is opt-in with aggregate-only data, pages bounded and revocable", async () => {
  await act(coordinator, { action: "publish", enabled: true });
  const res = await f.send("public/" + site);
  assert.equal(res.status, 200);
  assert.doesNotMatch(
    await res.text(),
    /phone|Truck|SS-102|private|neighbour|24.91|photos|reason|SPEC-19|assigned/,
  );
  const page = await get(auditor);
  assert.ok(page.more);
  assert.equal(page.events.length, 10);
  assert.ok((await get(auditor, 1)).events.length > 0);
  await act(coordinator, { action: "publish", enabled: false });
  assert.equal((await f.send("public/" + site)).status, 404);
});
test("logout and administrative revocation invalidate persisted sessions", async () => {
  const cookie = login[worker.name];
  await f.send("logout", {}, cookie);
  assert.equal((await f.send("me", undefined, cookie)).status, 401);
  await provision(f.db, "disable", resident.name);
  assert.equal(
    (await f.send("me", undefined, login[resident.name])).status,
    401,
  );
});
test("each change and closure keeps its schedule, only same-day independent visits complete a checkpoint", async () => {
  assert.equal(
    (await f.send("agenda", undefined, login[coordinator.name])).status,
    200,
  );
  const u = await f.login(worker);
  assert.equal((await f.send("agenda", undefined, u)).status, 403);
  const rows = await f.db.reminders
    .find({ site, from: { $ne: "sample" } })
    .toArray();
  assert.equal(rows.length, 12);
  const today = Math.floor((Date.now() + 18000000) / day);
  await f.db.reminders.updateOne(
    { _id: rows[0]._id },
    { $set: { date: today } },
  );
  await f.db.reminders.updateOne(
    { _id: rows[1]._id },
    { $set: { date: today - 1 } },
  );
  await act(coordinator, {
    ...report,
    main: "clear",
    near: "clear",
    channel: "phone",
  });
  assert.equal(
    (await f.db.reminders.findOne({ _id: rows[0]._id }))?.checked,
    undefined,
  );
  await act(auditor, {
    action: "audit",
    revision: null,
    main: "clear",
    near: "clear",
  });
  assert.ok((await f.db.reminders.findOne({ _id: rows[0]._id }))?.checked);
  assert.equal(
    (await f.db.reminders.findOne({ _id: rows[1]._id }))?.checked,
    undefined,
  );
});
