import test from "node:test";
import assert from "node:assert/strict";
import {
  apply,
  initial,
  start,
  hour,
  day,
  due,
  valid,
  normalize,
  matches,
  register,
  localDate,
  ratio,
  places,
  facility,
} from "./domain.ts";
import { metrics } from "./db.ts";
const u = { name: "sana", role: "Resident" },
  o = { name: "omar", role: "Coordinator" },
  a = { name: "hina", role: "Auditor" },
  w = { name: "ali", role: "Worker" };
const b = { place: places[0], material: "Mixed", at: start, source: "App" },
  job = {
    worker: "ali",
    partner: "Green Route",
    facility,
    delay: 0,
    id: "QP-101",
  };
function setup() {
  const s = initial() as any;
  s.budget = {
    homes: 100,
    paying: 80,
    fee: 200,
    backing: 0,
    wages: 5000,
    transport: 3000,
    receiving: 1000,
    review: 500,
    other: 100,
  };
  apply(s, u, "report", b);
  return s;
}
test("status, permissions and assignment invalidation", () => {
  const s = setup();
  assert.throws(() => apply(s, u, "assign", job));
  const c = apply(s, o, "assign", job).c;
  const old = c.job.code;
  assert.equal(c.pickup, "Scheduled");
  apply(s, o, "assign", job);
  assert.notEqual(c.job.code, old);
  assert.throws(() => apply(s, w, "collect", job));
});
test("expiry and inclusive opening, exclusive closing", () => {
  const s = setup();
  const { job: j } = apply(s, o, "assign", job).c;
  assert.ok(valid(j, start));
  assert.ok(!valid(j, start - 1));
  assert.ok(!valid(j, start + hour));
  s.permit.until = start;
  assert.throws(() => apply(s, w, "arrive", job), /Blocked/);
});
test("normalized receipt, register fields and kg", () => {
  assert.equal(normalize(" hR 1 00 "), "HR100");
  const j = { vehicle: "K-17", facility };
  assert.ok(matches(register[1], j, localDate(start), 40));
  assert.ok(!matches(register[1], j, localDate(start), 41));
  assert.ok(!matches(register[2], j, localDate(start), 40));
});
test("Karachi midnight and due times", () => {
  assert.equal(localDate(start + 14 * hour - 1), "2026-06-10");
  assert.equal(localDate(start + 14 * hour), "2026-06-11");
  assert.deepEqual(due(start), [
    start + day,
    start + 7 * day,
    start + 30 * day,
    start + 90 * day,
  ]);
});
test("repeat observation, unknown inspection, linked return and denominators", () => {
  const s = setup();
  apply(s, u, "report", b);
  assert.equal(s.cases.length, 1);
  const c = s.cases[0];
  assert.equal(c.reports.length, 2);
  assert.equal(ratio(0, 0), "No data");
  c.baseline = start;
  s.now += day;
  assert.equal(metrics(s)["Clean / observed"], "No data");
  assert.equal(metrics(s)["Checked / due"], "0/1");
  apply(s, a, "inspect", { ...job, slot: "24h", result: "Waste returned" });
  assert.equal(s.cases[0].parent, c.id);
  assert.equal(metrics(s)["Clean / observed"], "0/1");
});
test("backdated reports deduplicate by observation time, then need inspection after collection", () => {
  const s = initial(),
    early = { ...b, at: start - 12 * hour };
  apply(s, u, "report", early);
  apply(s, u, "report", early);
  assert.equal(s.cases.length, 1);
  const c = s.cases[0];
  c.collected = { at: start - hour };
  const later = apply(s, u, "report", b).c;
  assert.ok(later.needsInspection);
  assert.equal(later.parent, undefined);
});
test("withdrawn facility and hazardous corroboration stop scheduled work", () => {
  const s = setup();
  const c = apply(s, o, "assign", job).c;
  s.permit.accepting = false;
  assert.throws(() => apply(s, w, "arrive", job), /accepting/);
  apply(s, u, "report", { ...b, material: "Sharps" });
  assert.equal(c.job, undefined);
  assert.equal(c.commitments[0].closed, "Safety hold");
});
test("reading the seven day rate excludes missing visits and other slots", () => {
  const s = setup();
  s.now += 7 * day;
  s.cases = Array.from({ length: 5 }, (_, i) => ({
    ...s.cases[0],
    baseline: start,
    checks:
      i === 4
        ? []
        : [
            { slot: "24h", result: "Clean" },
            { slot: "7d", result: i < 2 ? "Clean" : "Waste returned" },
          ],
  }));
  assert.equal(metrics(s)["Clean / observed"], "6/8");
  assert.equal(metrics(s)["Checked / due"], "8/10");
  assert.equal(metrics(s)["Day 7 clean / seen"], "2/4");
});
test("video regression: day two return and day seven nearby pile remain visible", () => {
  const s = setup(),
    c = s.cases[0];
  c.baseline = start;
  for (const [offset, slot, result, adjacent] of [
    [1, "24h", "Clean", "Clean"],
    [2, "Extra", "Waste returned", "Clean"],
    [7, "7d", "Clean", "Waste returned"],
  ] as const) {
    s.now = start + offset * day;
    apply(s, a, "inspect", { id: c.id, slot, result, adjacent });
  }
  assert.equal(metrics(s)["Clean / observed"], "2/3");
  assert.equal(metrics(s)["Both clear / paired visits"], "1/3");
  assert.equal(metrics(s)["Nearby waste sightings"], 1);
  assert.equal(metrics(s)["Returns observed"], 1);
  assert.equal(metrics(s)["Day 7 both clear / paired"], "0/1");
});
