import test, { after, before } from "node:test";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import request from "supertest";
import { database, col } from "./db.ts";
import { server } from "./server.ts";
import { places, start, facility } from "./domain.ts";
import { funded } from "./story.ts";
const app = server();
let close: () => Promise<void>;
const users: any = {};
const omar = "omar",
  hina = "hina",
  ali = "ali",
  sadia = "sadia",
  sana = "sana";
const id = "QP-101",
  other = "QP-102";
const reason = "Checked the fictional partner register";
const assign = {
  worker: ali,
  delay: 0,
  facility,
  partner: "Green Route",
  reason,
};
before(async () => {
  close = await database("test");
  for (const name of [omar, hina, ali, sadia, sana, "noor"]) {
    const session = request.agent(app);
    const t = await session.get("/api/session");
    const res = await session
      .post("/api/login")
      .set("X-CSRF", t.body.csrf)
      .send({ name, password: "ParkDemo26!" })
      .expect(200);
    users[name] = { session, csrf: res.body.csrf };
  }
});
after(async () => await close?.());
const act = (who: string, a: string, body: any, code = 200) =>
  users[who].session
    .post("/api/do/" + a)
    .set("X-CSRF", users[who].csrf)
    .set("Idempotency-Key", randomUUID())
    .send(body)
    .expect(code);
const get = async (who: string) =>
  (await users[who].session.get("/api/view").expect(200)).body;
const checkCode = (code: string, status: number) =>
  users[sana].session
    .post("/api/check")
    .set("X-CSRF", users[sana].csrf)
    .send({ code, place: places[0] })
    .expect(status);
test("missing funding and unavailable partner prevent collection, maintain field evidence and revoke outstanding codes", async () => {
  for (const place of places)
    await act(sana, "report", {
      place,
      source: "App",
      at: start,
      bags: 2,
      note: "Waste outside",
      material: "Mixed",
    });
  await act(omar, "assign", { id, ...assign }, 409);
  await act(ali, "budget", { budget: funded }, 403);
  await act(omar, "budget", { budget: { ...funded, paying: 501 } }, 400);
  await act(omar, "budget", { budget: funded });
  await act(omar, "assign", { id, ...assign });
  const old = (await get(ali)).cases[0].job.code;
  await checkCode(old, 200);
  await act(omar, "service", { mode: "Monitoring only", reason });
  await checkCode(old, 404);
  await act(omar, "assign", { id, ...assign }, 409);
  await act(hina, "inspect", {
    id,
    slot: "Survey",
    result: "Waste returned",
    adjacent: "Unknown",
  });
  await act(omar, "service", { mode: "Partner available", reason });
  assert.equal((await get(ali)).cases.length, 0);
  await act(omar, "assign", { id, ...assign });
  await act(omar, "budget", { budget: { ...funded, paying: 10 } });
  assert.equal((await get(ali)).cases.length, 0);
  await act(omar, "budget", { budget: funded });
});
test("voluntary sample excludes unseen households and hides operational details", async () => {
  const counts = { invited: 40, enrolled: 20, seen: 10, onTime: 8, reason };
  await act(omar, "participation", { ...counts, seen: 21 }, 400);
  await act(sana, "participation", counts, 403);
  await act(omar, "participation", counts);
  const data = await get(hina);
  assert.equal(data.metrics["On time / observed homes"], "8/10");
  assert.equal(data.metrics["Unassessed handovers"], 10);
  assert.equal((await get(sana)).sample, undefined);
  assert.equal((await get(ali)).finance, undefined);
});
test("renewals invalidate old references and a shared load reserves once and is decided atomically", async () => {
  await act(omar, "assign", { ...assign, id });
  const first = (await get(ali)).cases[0].job.code;
  await act(hina, "advance", { id, hours: "1" });
  await act(ali, "arrive", { id }, 409);
  await act(omar, "renew", { id, reason });
  await checkCode(first, 404);
  await checkCode((await get(ali)).cases[0].job.code, 200);
  await act(omar, "assign", { ...assign, id: other });
  for (const stop of [id, other]) {
    await act(ali, "arrive", { id: stop });
    await act(ali, "collect", {
      id: stop,
      kg: 40,
      source: "Measured",
      separated: null,
    });
  }
  const ticket = { id, number: "HR500", kg: 80, reason, stops: [other] };
  await act(ali, "ticket", { ...ticket, stops: [id] }, 409);
  await act("noor", "ticket", ticket, 403);
  await act(ali, "ticket", { ...ticket, kg: 40 });
  assert.equal(
    (await get(hina)).cases.find((x: any) => x.id === other).disposal,
    "Pending",
  );
  await act(ali, "ticket", ticket);
  await act(hina, "reject", { id: other, reason });
  assert.equal(await col("claims").countDocuments({ number: "HR500" }), 0);
  await act(ali, "ticket", ticket);
  await act(hina, "approve", { id: other, reason });
  assert.equal(await col("claims").countDocuments({ number: "HR500" }), 1);
  const data = await get(hina);
  assert.ok(
    data.cases.every(
      (x: any) =>
        x.disposal === "Verified" && x.claims.at(-1).allocations.length === 2,
    ),
  );
  assert.equal(
    data.events.filter((e: any) => e.action === "approve").length,
    2,
  );
  await act(hina, "spotcheck", { id, reason, result: "Corroborated" }, 403);
  await act(sadia, "spotcheck", { id, reason, result: "Discrepancy" });
  assert.equal(
    (await get(omar)).cases.find((x: any) => x.id === id).disposal,
    "Disputed",
  );
  const disputed = await get(omar);
  assert.ok(disputed.cases.every((c: any) => c.disposal === "Disputed"));
  assert.equal(disputed.metrics["Verified / collected"], "0/2");
  assert.equal(disputed.metrics["Pending disposal"], 2);
  assert.equal(
    disputed.events.filter((v: any) => v.action === "spotcheck").length,
    2,
  );
  await act(sadia, "spotcheck", { id, reason, result: "Corroborated" });
  assert.equal((await get(omar)).metrics["Verified / collected"], "2/2");
  await act(sadia, "spotcheck", { id, reason, result: "Corroborated" }, 403);
});
test("a field finding requires independent review and resources, then follow-up can disprove it", async () => {
  const b = {
    id,
    cause: "Missed route",
    reason: "Log shows vehicle did not arrive",
    alternative: "Bins could be full",
    action: "Test morning route",
    delay: 24,
  };
  const service = {
    id,
    kind: "Service change",
    reason: "Replaced morning window",
  };
  await act(omar, "investigate", { ...b, cause: "Unknown" });
  await act(hina, "validate", { id, reason, decision: "Supported" }, 409);
  await act(hina, "validate", { id, reason, decision: "More evidence" });
  await act(omar, "investigate", b);
  await act(omar, "implement", service, 409);
  await act(omar, "validate", { id, reason, decision: "Supported" }, 403);
  await act(hina, "validate", { id, reason, decision: "Supported" });
  await act(omar, "service", { mode: "Monitoring only", reason });
  await act(omar, "implement", service, 409);
  await act(omar, "service", { mode: "Partner available", reason });
  await act(omar, "implement", service);
  await act(omar, "implement", service, 409);
  const visit = {
    id,
    cycle: "Intervention",
    slot: "24h",
    result: "Clean",
    adjacent: "Clean",
  };
  await act(hina, "inspect", visit, 409);
  await act(hina, "advance", { id, hours: "24" });
  await act(hina, "inspect", visit);
  await act(hina, "inspect", visit, 409);
  await act(hina, "advance", { id, hours: "24" });
  await act(hina, "inspect", {
    ...visit,
    slot: "Extra",
    adjacent: "Waste returned",
  });
  const x = (await get(omar)).cases.find((x: any) => x.id === id);
  assert.equal(x.trial.status, "Waste seen again");
  assert.equal(x.trials[0].decision, "More evidence");
  assert.equal(x.trials[1].budget.paying, 150);
  assert.equal(
    (await get(sana)).cases.find((x: any) => x.id === id).trials,
    undefined,
  );
});
