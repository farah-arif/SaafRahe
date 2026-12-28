// A playable snapshot produced with the same schemas, transitions and
// transactions as a real demo session. Never pointed at the saved demo.
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { change, col } from "./db.ts";
import { facility, places, start, schemas } from "./domain.ts";
export const funded = {
  homes: 500,
  paying: 150,
  fee: 300,
  backing: 0,
  wages: 26000,
  transport: 7000,
  receiving: 5000,
  review: 4000,
  other: 3000,
};
export async function story() {
  if (
    !["psk_story", "psk_test"].includes(mongoose.connection.name!) ||
    (await col("world").findOne({})).s.cases.length
  )
    throw Error("Use a fresh temporary story database");
  const demo = async (name: string, a: string, b: any) => {
    const u = await col("users").findOne({ name });
    const r = await change(u, a, schemas[a].parse(b), randomUUID());
    if (r.status !== 200) throw Error(a + " · " + r.message);
  };
  const id = "QP-101",
    next = "QP-102";
  const report = {
    place: places[0],
    at: start,
    material: "Mixed",
    bags: 5,
    note: "Five bags beside the entrance bin",
  };
  await demo("sana", "report", { ...report, source: "App" });
  await demo("omar", "report", { ...report, source: "Phone" });
  await demo("omar", "budget", { budget: funded });
  await demo("omar", "participation", {
    invited: 50,
    enrolled: 20,
    seen: 15,
    onTime: 13,
    reason: "Fictional morning route sample",
  });
  await demo("omar", "assign", {
    id,
    worker: "ali",
    partner: "Green Route",
    facility,
    delay: 0,
    reason: "Fictional service agreement",
  });
  await demo("ali", "arrive", { id });
  await demo("ali", "collect", {
    id,
    kg: 40,
    source: "Measured",
    separated: null,
  });
  for (const number of ["HR100", "HR200"])
    await demo("ali", "ticket", {
      id,
      number,
      kg: 40,
      reason: "Sample receipt " + number,
    });
  await demo("hina", "approve", {
    id,
    reason: "Date, register, weight and vehicle match",
  });
  await demo("hina", "baseline", { id });
  for (const [hours, slot, result, adjacent] of [
    ["24", "24h", "Clean", "Clean"],
    ["24", "Extra", "Waste returned", "Clean"],
    ["120", "7d", "Clean", "Waste returned"],
  ]) {
    await demo("hina", "advance", { id, hours });
    await demo("hina", "inspect", { id, slot, result, adjacent });
    if (slot === "Extra")
      await demo("omar", "plan", {
        id: next,
        reason: "Compare arrival logs with planned pickup",
        delay: 24,
      });
  }
}
