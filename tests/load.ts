import { fixture, report, resident } from "./fixture.ts";
import { execute } from "../src/actions.ts";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const { db, site, close } = await fixture();
try {
  const start = performance.now();
  const times = await Promise.all(
    Array.from({ length: 300 }, async () => {
      await execute(db, resident, { ...report, site }, randomUUID());
      return Math.round(performance.now() - start);
    }),
  );
  const count = await db.cases.countDocuments({ active: true });
  assert.equal(count, 1);
  assert.equal(await db.visits.countDocuments(), 300);
  assert.equal((await db.cases.findOne({ site }))?.reports, 300);
  times.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      reports: 300,
      cases: count,
      p50ms: times[149],
      p95ms: times[284],
      totalms: times[299],
    }),
  );
} finally {
  await close();
}
