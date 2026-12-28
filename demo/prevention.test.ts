import { test } from "node:test";
import assert from "node:assert/strict";
import {
  observed,
  trialSummary,
  finances,
  schedule,
  indicators,
  visits,
} from "./outcomes.ts";
import { day, start, initial, apply, schemas, hour } from "./domain.ts";
import { funded } from "./story.ts";
function visit(n: number, result = "Clean", adjacent = "Clean") {
  return {
    at: start + n * day,
    slot:
      ({ 1: "24h", 7: "7d", 30: "30d", 90: "90d" } as Record<number, string>)[
        n
      ] ?? "Extra",
    cycle: "Intervention",
    result,
    adjacent,
  };
}
const fixture = (checks: any[] = []) => ({
  baseline: start,
  trials: [{ started: start, firstCheck: 0, kind: "Service change" }],
  checks,
  reports: [],
});
test("video result is never counted as a clear neighborhood", () => {
  const c = fixture([
    visit(1),
    visit(2, "Waste returned"),
    visit(7, "Clean", "Waste returned"),
  ]);
  const s = observed(c, start + 7 * day);
  assert.equal(s.status, "Unresolved");
  assert.equal(s.returned, true);
  assert.equal(s.nearby, true);
  const m = indicators([c], start + 7 * day);
  assert.equal(m["Both clear / paired visits"], "1/3");
  assert.equal(m["Day 7 both clear / paired"], "0/1");
});
test("no inference from missing street observations or repeated clean entries", () => {
  const c = fixture([
    visit(1),
    visit(1),
    visit(7),
    visit(30, "Clean", "Unknown"),
  ]);
  const t = trialSummary(c, [c], start + 30 * day)!;
  assert.equal(t.status, "Evidence incomplete");
  assert.equal(t.days, 2);
  assert.equal(indicators([c], start + 30 * day)["Nearby unknown"], 1);
});
test("a return at the same location overrides favorable samples", () => {
  const c = fixture(Array.from({ length: 30 }, (_, i) => visit(i + 1)));
  assert.equal(
    trialSummary(c, [c], start + 30 * day)?.status,
    "Clear at sampled visits",
  );
  const other = { checks: [visit(14, "Clean", "Waste returned")], reports: [] };
  assert.equal(
    trialSummary(c, [c, other], start + 30 * day)?.status,
    "Waste seen again",
  );
  c.checks.splice(12, 1);
  assert.equal(
    trialSummary(c, [c], start + 30 * day)?.status,
    "Clear at sampled visits",
  );
  assert.equal(trialSummary(c, [c], start + 90 * day)?.gap, true);
});
test("checkpoint windows cannot backfill a missed visit in the wrong cycle", () => {
  for (const [i, slot] of visits.entries()) {
    const n = [1, 7, 30, 90][i],
      now = start + n * day;
    const s = initial(),
      aud = { role: "Auditor", name: "hina" };
    s.cases = [{ ...fixture(), id: "QP-101", commitments: [] }];
    const b = {
      id: "QP-101",
      result: "Clean",
      adjacent: "Clean",
      slot,
      cycle: "Intervention",
    };
    s.now = now - 1;
    assert.throws(() => apply(s, aud, "inspect", b));
    s.now = now + day;
    assert.throws(() => apply(s, aud, "inspect", b));
    s.now = now;
    apply(s, aud, "inspect", b);
    assert.throws(() => apply(s, aud, "inspect", b));
    assert.ok(schedule(start, [], now)[i].open);
    assert.equal(observed(s.cases[0], now).dates[i].missing, true);
  }
});
test("monthly calculator handles shortfalls, zero fees, impossible coverage and realistic bounds", () => {
  assert.equal(finances(funded).balance, 0);
  assert.equal(finances({ ...funded, paying: 100 }).balance, -15000);
  assert.equal(finances({ ...funded, fee: 0 }).minimum, null);
  assert.equal(finances({ ...funded, backing: 45000, fee: 0 }).minimum, 0);
  assert.ok(finances({ ...funded, fee: 1 }).minimum! > funded.homes);
  for (const invalid of [
    { paying: 501 },
    { fee: 0.5 },
    { homes: 0 },
    { transport: -1 },
    { review: 1e14 },
  ]) {
    assert.equal(
      schemas.budget.safeParse({ budget: { ...funded, ...invalid } }).success,
      false,
    );
  }
});
test("unknown reports stay open, pausing does not require a case and monitoring has its own limits", () => {
  const s = initial(),
    o = { role: "Coordinator", name: "omar" },
    aud = { role: "Auditor", name: "hina" };
  apply(s, o, "service", {
    mode: "Monitoring only",
    reason: "Unconfirmed receiver",
  });
  apply(s, o, "report", {
    at: s.now,
    place: "Adjacent street",
    source: "Phone",
    material: "Mixed",
  });
  const c = s.cases[0],
    id = c.id,
    reason = "Independent notes";
  apply(s, aud, "inspect", {
    id,
    slot: "Survey",
    result: "Waste returned",
    adjacent: "Clean",
  });
  apply(s, o, "investigate", {
    id,
    cause: "Overflow",
    action: "Consider bin changes",
    alternative: "Missed collection",
    reason,
    delay: 24,
  });
  apply(s, aud, "validate", { id, decision: "Supported", reason });
  assert.throws(() =>
    apply(s, o, "implement", { id, kind: "Service change", reason }),
  );
  apply(s, o, "implement", { id, kind: "Observation only", reason });
  s.now += hour;
  apply(s, o, "report", {
    at: s.now,
    place: "Qalandaria Park entrance",
    source: "Phone",
    material: "Mixed",
  });
  assert.equal(
    trialSummary(c, s.cases, s.now)?.status,
    "Report needs inspection",
  );
});
test("same-material two-point route hints exclude paused, hazardous and unrelated pickups", async () => {
  const { routeOptions } = await import("./outcomes.ts");
  const a = {
    id: "A",
    pickup: "Reported",
    material: "Mixed",
    place: "Qalandaria Park entrance",
  };
  const b = { ...a, id: "B", place: "Adjacent street" };
  assert.equal(routeOptions([a, b], true).length, 0);
  assert.equal(routeOptions([a, b], false).length, 1);
  for (const extra of [
    { job: {} },
    { needsInspection: true },
    { hazard: true },
    { material: "Organic" },
  ])
    assert.equal(routeOptions([a, { ...b, ...extra }], false).length, 0);
});
test("equal observation windows exclude unpaired readings from the comparison", () => {
  const c = fixture([
    visit(-4),
    visit(-1, "Waste returned"),
    visit(1),
    visit(2, "Clean", "Unknown"),
  ]);
  c.trials[0].firstCheck = 2;
  const t = trialSummary(c, [c], start + day * 2)!;
  assert.equal(t.before.rate, "0/1");
  assert.equal(t.after.rate, "1/1");
  assert.equal(t.after.missing, 1);
  assert.equal(t.status, "Evidence incomplete");
});
test("four samples do not imply 90 days, unrelated places never affect a trial", () => {
  const c = { ...fixture([1, 7, 30, 90].map((n) => visit(n))), place: "gate" };
  const other = { ...fixture([visit(3, "Waste returned")]), place: "mall" };
  const t = trialSummary(c, [c, other], start + 90 * day)!;
  assert.deepEqual([t.days, t.checked, t.unknown, t.out], [4, 4, 86, false]);
});
test("one active heap survives a day without a report", () => {
  const s = initial();
  for (const n of [0, 3, 27]) {
    s.now = start + n * hour;
    apply(s, { name: "sana", role: "Resident" }, "report", {
      at: s.now,
      source: "App",
      material: "Mixed",
      place: "Qalandaria Park entrance",
    });
  }
  assert.equal(s.cases.length, 1);
  assert.equal(s.cases[0].reports.length, 3);
});
