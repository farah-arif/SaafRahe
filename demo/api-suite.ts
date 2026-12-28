import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { database, change, col, metrics } from "./db.ts";
import { server } from "./server.ts";
import { places, start, facility, day } from "./domain.ts";
import mongoose from "mongoose";
const app = server();
let stop: () => Promise<void>;
const agents: any = {},
  tokens: any = {};
const report = {
    place: places[0],
    material: "Mixed",
    bags: 2,
    note: "Private pile sample",
    source: "App",
    at: start,
  },
  assign = {
    worker: "ali",
    partner: "Green Route",
    facility,
    delay: 0,
    reason: "Phone agreement",
  },
  ticket = { number: "HR200", kg: 40, reason: "Corrected receipt" },
  reason = "Reviewed separately";
let id = "QP-101",
  code = "";
const world = async () => (await col("world").findOne({})).s;
async function login(name: string) {
  const agent = request.agent(app);
  const { body, headers } = await agent.get("/api/session");
  assert.match(String(headers["set-cookie"]), /HttpOnly.*SameSite=Strict/);
  await agent
    .post("/api/login")
    .send({ name, password: "ParkDemo26!" })
    .expect(403);
  const r = await agent
    .post("/api/login")
    .set("X-CSRF", body.csrf)
    .send({ name, password: "ParkDemo26!" })
    .expect(200);
  agents[name] = agent;
  tokens[name] = r.body.csrf;
}
const post = (name: string, path: string, b: any) =>
  agents[name]
    .post("/api/" + path)
    .set("X-CSRF", tokens[name])
    .send(b);
const act = (
  name: string,
  a: string,
  b: any = {},
  status = 200,
  key = randomUUID(),
) =>
  post(
    name,
    "do/" + a,
    ["report", "budget", "service", "participation"].includes(a)
      ? b
      : { id, ...b },
  )
    .set("Idempotency-Key", key)
    .expect(status);
const view = async (n: string) =>
  (await agents[n].get("/api/view").expect(200)).body;
const verify = (code: string, status: number) =>
  post("sana", "check", { code, place: places[0] }).expect(status);
before(async () => {
  stop = await database("test");
  assert.equal(mongoose.connection.name, "psk_test");
  for (const n of ["sana", "omar", "ali", "noor", "bilal", "hina", "zara"])
    await login(n);
});
after(async () => {
  await stop?.();
});
test("session, validation, idempotent report and private evidence", async () => {
  await request(app).get("/api/view").expect(401);
  await act("sana", "report", { ...report, role: "Auditor" }, 400);
  const key = randomUUID();
  await act("sana", "report", report, 200, key);
  await act("sana", "report", report, 200, key);
  await act("omar", "report", { ...report, source: "Phone" });
  assert.equal((await world()).cases[0].reports.length, 2);
  assert.equal((await view("zara")).cases.length, 0);
  assert.equal((await view("sana")).cases[0].reports.length, 1);
  assert.equal(await col("events").countDocuments({ action: "report" }), 2);
});
test("worker ownership, approval, reassignment, cancellation, support and revoked codes", async () => {
  await act("omar", "assign", assign, 409);
  await act("omar", "budget", {
    budget: {
      homes: 100,
      paying: 80,
      fee: 200,
      backing: 0,
      wages: 5000,
      transport: 3000,
      receiving: 1000,
      review: 500,
      other: 100,
    },
  });
  await act("bilal", "assign", assign, 403);
  await act("omar", "assign", { ...assign, worker: "bilal" }, 409);
  await act("omar", "assign", { ...assign, facility: "None" }, 409);
  await act("omar", "assign", assign);
  assert.equal((await view("noor")).cases.length, 0);
  await act("noor", "arrive", {}, 403);
  code = (await view("ali")).cases[0].job.code;
  await verify(code, 200);
  await act("omar", "assign", assign);
  await verify(code, 404);
  code = (await view("ali")).cases[0].job.code;
  await act("omar", "cancel", { kind: "Safety cancellation", reason });
  await verify(code, 404);
  await act("omar", "assign", assign);
  await act("ali", "support", { reason });
  assert.equal((await world()).cases[0].pickup, "Support requested");
});
test("expired permit at start and rollback leave no partial event", async () => {
  await act("omar", "assign", assign);
  await col("world").updateOne({}, { $set: { "s.permit.until": start } });
  await act("ali", "arrive", {}, 409);
  await col("world").updateOne(
    {},
    { $set: { "s.permit.until": start + 30 * day } },
  );
  await assert.rejects(
    change(
      { name: "ali", role: "Worker" },
      "arrive",
      { id },
      randomUUID(),
      true,
    ),
    /Rollback/,
  );
  assert.equal((await world()).cases[0].pickup, "Scheduled");
  assert.equal(await col("events").countDocuments({ action: "arrive" }), 0);
});
async function collect() {
  await act("ali", "arrive");
  await act("ali", "collect", { kg: 40, source: "Measured", separated: true });
}
test("baseline alone cannot verify, old receipt, mismatch, appeal, correction and rejection", async () => {
  await collect();
  await act("hina", "baseline");
  await act("hina", "approve", { reason }, 409);
  await act("ali", "ticket", { ...ticket, number: " hr 1 00 " });
  await act("ali", "appeal", { reason });
  await act("sana", "concern", { reason }, 409);
  await act("ali", "appeal", { reason }, 409);
  for (const action of ["blocked concern", "blocked appeal"]) {
    const e = (await view("omar")).events.find(
      (e: { action: string }) => e.action === action,
    );
    assert.equal(e.actor, "Private");
    assert.equal(e.role, "Private");
    assert.equal(e.evidence, undefined);
  }
  await act("hina", "resolve", { reason });
  await act("ali", "ticket", { ...ticket, number: "HR300" });
  await act("ali", "ticket", { ...ticket, number: "HR400" });
  await act("hina", "reject", { reason });
  const c = (await world()).cases[0];
  assert.match(c.claims[0].result, /Already used/);
  assert.match(c.claims[1].result, /mismatch/);
  assert.equal(c.claims[2].decision, reason);
  assert.equal(c.disposal, "Review");
});
test("concurrent independent claims reserve one normalized ticket and preserve both attempts", async () => {
  await act("sana", "report", { ...report, place: places[1] });
  id = "QP-102";
  await act("omar", "assign", assign);
  await collect();
  const key = randomUUID();
  await Promise.all([
    act("ali", "ticket", { ...ticket, id: "QP-101" }, 200, key),
    act("ali", "ticket", { ...ticket, number: "hr 200" }),
  ]);
  await act("ali", "ticket", { ...ticket, id: "QP-101" }, 200, key);
  const { cases } = await world();
  assert.equal(
    cases.filter((c: any) => c.disposal === "Awaiting audit").length,
    1,
  );
  assert.equal(cases.filter((c: any) => c.disposal === "Review").length, 1);
  assert.equal(await col("claims").countDocuments({ number: "HR200" }), 1);
  assert.equal(await col("events").countDocuments({ evidence: "HR200" }), 2);
  id = cases.find((c: any) => c.disposal === "Awaiting audit").id;
});
test("independent approval, unsupported concern and persistence across app restart", async () => {
  for (const n of ["omar", "ali"]) await act(n, "approve", { reason }, 403);
  await act("hina", "approve", { reason });
  await act("sana", "concern", { reason });
  await act("sana", "concern", { reason }, 409);
  await act("ali", "appeal", { reason }, 403);
  for (const action of ["blocked concern", "blocked appeal"]) {
    const e = (await view("omar")).events.find(
      (e: { action: string }) => e.action === action,
    );
    assert.equal(e.actor, "Private");
    assert.equal(e.role, "Private");
    assert.equal(e.evidence, undefined);
  }
  await act("hina", "resolve", { reason });
  const c = (await world()).cases.find((x: any) => x.id === id);
  assert.equal(c.disposal, "Verified");
  assert.equal(c.reviews.at(-1).outcome, reason);
  assert.deepEqual(
    (await view("sana")).cases.find((x: any) => x.id === id).myOutcomes,
    [reason],
  );
  assert.equal(
    (await view("omar")).events.find((x: any) => x.action === "concern").actor,
    "Private",
  );
  assert.equal(
    (await view("omar")).cases.find((x: any) => x.id === id).reports[0].by,
    undefined,
  );
  assert.ok(
    (await view("ali")).outcomes.includes("Concern reviewed privately"),
  );
  const fresh = request.agent(server());
  const session = await fresh.get("/api/session");
  await fresh
    .post("/api/login")
    .set("X-CSRF", session.body.csrf)
    .send({ name: "sana", password: "ParkDemo26!" })
    .expect(200);
  assert.equal(
    (await fresh.get("/api/view")).body.cases.find((x: any) => x.id === id)
      .disposal,
    "Verified",
  );
});
test("linked recurrence, displacement and unknown checks", async () => {
  if (id === "QP-102") await act("hina", "baseline");
  await act("hina", "advance", { hours: "24" });
  await act("hina", "inspect", {
    slot: "24h",
    result: "Clean",
    adjacent: "Waste returned",
  });
  await act("hina", "advance", { hours: "24" });
  await act("hina", "inspect", {
    slot: "Extra",
    result: "Waste returned",
    adjacent: "Clean",
  });
  await act("hina", "advance", { hours: "120" });
  const s = await world(),
    c = s.cases.find((x: any) => x.id === id);
  assert.equal(c.disposal, "Verified");
  assert.match(c.hypothesis, /displacement/);
  assert.equal(s.cases[0].parent, id);
  assert.equal(metrics(s)["Day 7 clean / seen"], "No data");
  assert.ok(metrics(s)["Unknown checks"] >= 1);
});
test("hazard, public privacy, logout and blocked event persistence", async () => {
  const r = await act("sana", "report", {
    ...report,
    at: start + 7 * day,
    material: "Chemical",
  });
  id = r.body.id;
  await act("omar", "assign", assign, 409);
  for (const p of [
    "/",
    "/how-it-works",
    "/sitemap.xml",
    "/robots.txt",
    "/health",
    "/api/session",
  ]) {
    const res = await request(app).get(p).expect(200);
    assert.doesNotMatch(res.text, /Private pile|HR200|QP-101/);
    assert.match(res.headers["x-robots-tag"], /noindex/);
  }
  assert.ok(await col("events").countDocuments({ action: "blocked assign" }));
  await post("sana", "logout", {}).expect(200);
  await agents.sana.get("/api/view").expect(401);
});
test("rate limits unknown verification and login attempts", async () => {
  const agent = request.agent(app);
  const csrf = (await agent.get("/api/session")).body.csrf;
  for (const path of ["check", "login"]) {
    let status = 0;
    for (let n = 0; n < 22 && status !== 429; n++)
      status = (
        await agent
          .post("/api/" + path)
          .set("X-CSRF", csrf)
          .send(
            path === "check"
              ? { code: "unknown", place: places[0] }
              : { name: "nobody", password: "no" },
          )
      ).status;
    assert.equal(status, 429);
  }
});
