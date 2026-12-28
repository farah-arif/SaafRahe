import test from "node:test";
import assert from "node:assert/strict";
import { CheckState } from "./check-state.ts";
test("stale pickup matches after offline or edited input are discarded", async () => {
  const gate = new CheckState();
  const first = gate.verify(async () => ({ alias: "Cedar" }));
  gate.invalidate();
  assert.equal(await first, false);
  assert.equal(
    await gate.verify(async () => {
      throw new Error("network");
    }),
    false,
  );
  assert.deepEqual(await gate.verify(async () => ({ alias: "Palm" })), {
    alias: "Palm",
  });
});
