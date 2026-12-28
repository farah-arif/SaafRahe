import { test } from "node:test";
import assert from "node:assert/strict";
import { summary, score, type Reading } from "../src/outcomes.ts";
import { day, localDay, midnight, hour, command } from "../src/model.ts";
import { band, wash } from "../src/evidence.ts";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
const first = localDay(Date.UTC(2026, 0, 3));
const at = (d: number) => midnight(first + d) + hour;
const read = (n: number, extra: Partial<Reading> = {}): Reading => ({
  site: "a",
  at: at(n),
  main: "clear",
  near: "clear",
  source: "audit",
  ...extra,
});
test("Karachi midnight, empty denominator and partial checks", () => {
  assert.equal(localDay(at(0) - hour - 1), first - 1);
  assert.equal(
    score("a", [read(1, { near: "unknown" })], first, 7).percent,
    null,
  );
  assert.equal(
    score("a", [read(1, { main: "waste", near: "unknown" })], first, 7).good,
    0,
  );
  assert.equal(score("a", [], first, 7).unknown, 7);
});
test("same-day conflicts, duplicates, other sites, community and unknown days", () => {
  const rows = [
    read(1),
    read(1),
    read(2, { near: "waste" }),
    read(2),
    read(1, { site: "b", near: "waste" }),
    read(3, { source: "community" }),
  ];
  const s = score("a", rows, first, 7);
  assert.deepEqual(
    [s.checked, s.good, s.unknown, s.nearby, s.percent],
    [2, 1, 5, 1, 50],
  );
  assert.deepEqual(score("a", rows.reverse(), first, 7), s);
});
test("four checks do not certify the intervening 86 days", () => {
  const r = [1, 7, 30, 90].map((n) => read(n));
  const s = score("a", r, first + 1, 90);
  assert.equal(s.good, 4);
  assert.equal(s.unknown, 86);
  assert.deepEqual(
    summary("a", r, at(91), at(0)).checks.map((x) => x.state),
    Array(4).fill("clear"),
  );
});
test("comparison excludes change day and unfinished day and matches elapsed windows", () => {
  const s = summary(
    "a",
    [read(-2), read(-1, { near: "waste" }), read(0), read(1), read(3)],
    at(3),
    at(0),
  );
  assert.equal(s.compare?.before.length, 2);
  assert.equal(s.compare?.before.percent, 50);
  assert.equal(s.compare.after.unknown, 1);
  assert.equal(s.recent.length, 28);
  assert.equal(s.checks[1].state, "future");
});
test("server converts to JPEG and strips EXIF, rejects invalid or unconsented files", async () => {
  const photo = await sharp({
    create: { width: 2000, height: 500, channels: 3, background: "orange" },
  })
    .withMetadata()
    .png()
    .toBuffer();
  const b64 = photo.toString("base64");
  assert.ok((await sharp(photo).metadata()).exif);
  const clean = await sharp(await wash(b64, true)).metadata();
  assert.equal(clean.format, "jpeg");
  assert.equal(clean.width, 1280);
  assert.equal(clean.exif, undefined);
  await assert.rejects(wash(b64));
  await assert.rejects(wash("PHN2Zz48L3N2Zz4=", true));
});
test("no clock, receipt, payment or role overrides in field commands", () => {
  for (const action of ["advance", "ticket", "budget", "approve"])
    assert.equal(command.safeParse({ action }).success, false);
  assert.equal(
    command.safeParse({
      action: "observe",
      site: randomUUID(),
      role: "auditor",
      main: "clear",
      near: "clear",
      channel: "app",
      hazard: false,
    }).success,
    false,
  );
  assert.equal(
    band(
      {
        _id: "a",
        name: "aa",
        nearby: "bb",
        area: "cc",
        schedule: "dd",
        point: { lat: 24, lon: 67 },
        created: 0,
        published: false,
      },
      { lat: 24, lon: 67, accuracy: 10 },
    ),
    "near",
  );
  assert.equal(day, 24 * hour);
});
test("first negative observation is dated without inferring an exact return", () => {
  const r = [
    read(2, { near: "waste", source: "community" }),
    read(5, { near: "waste" }),
    read(10),
  ];
  assert.equal(summary("a", r, at(12), at(0)).firstWaste, 5);
  assert.equal(summary("b", r, at(12), at(0)).firstWaste, null);
});
test("cost and two-extra-visits sensitivity use whole PKR and reject invalid inputs", async () => {
  const { budget, example } = await import("../src/cost.ts");
  const b = budget(example)!;
  assert.deepEqual(
    [b.count, b.field, b.coord, b.total, b.perSite, b.balance, b.extraBalance],
    [24, 8400, 9600, 22000, 5500, 6000, 3200],
  );
  for (const v of [0, -1, 0.5, Infinity, NaN, 101])
    assert.equal(budget({ ...example, sites: v }), undefined);
  assert.equal(budget({ ...example, offer: 0 })!.balance, -22000);
});
