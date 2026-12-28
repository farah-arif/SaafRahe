import { type ClientSession } from "mongodb";
import { randomUUID } from "node:crypto";
import { localDay, delays, type Visit, clear, dirty } from "./model.ts";
import type { Store } from "./store.ts";
export type Reminder = {
  _id: string;
  site: string;
  from: "cleanup" | "change" | "sample";
  anchor: string;
  date: number;
  offset: number;
  checked?: number;
};
export async function plan(
  db: Store,
  session: ClientSession,
  site: string,
  anchor: string,
  from: "cleanup" | "change",
  now: number,
) {
  await db.reminders.insertMany(
    delays.map((offset) => ({
      _id: randomUUID(),
      site,
      from,
      anchor,
      date: localDay(now) + offset,
      offset,
    })),
    { session },
  );
}
export async function observe(db: Store, session: ClientSession, row: Visit) {
  const { site, at, sample } = row;
  if (sample) {
    // One pending spot check per location, even when there are many reports.
    const filter = {
      site,
      from: "sample" as const,
      checked: { $exists: false },
    };
    if (!(await db.reminders.findOne(filter, { session })))
      await db.reminders.insertOne(
        {
          _id: randomUUID(),
          from: "sample",
          site,
          date: localDay(at),
          anchor: row._id,
          offset: 0,
        },
        { session },
      );
  }
  if (row.source === "audit" && (clear(row) || dirty(row))) {
    const today = localDay(at);
    await db.reminders.updateMany(
      {
        site,
        checked: { $exists: false },
        $or: [{ date: today }, { from: "sample", date: { $lte: today } }],
      },
      { $set: { checked: at } },
      { session },
    );
  }
}
export async function agenda(db: Store, page: number) {
  const today = localDay(Date.now());
  const rows = await db.reminders
    .find({
      checked: { $exists: false },
      $or: [{ date: { $gte: today - 7 } }, { from: "sample" }],
    })
    .sort({ date: 1, _id: 1 })
    .skip(page * 10)
    .limit(11)
    .toArray();
  const labels = await db.sites
    .find({ _id: { $in: rows.map((v) => v.site) } })
    .toArray();
  return {
    more: rows.length > 10,
    items: rows
      .slice(0, 10)
      .map((v) => ({
        id: v._id,
        name: labels.find((x) => x._id === v.site)?.name,
        site: v.site,
        date: v.date,
        state:
          v.date > today
            ? "future"
            : v.date === today
              ? "due"
              : v.from === "sample"
                ? "overdue"
                : "unknown",
        from: v.from,
        offset: v.offset,
      })),
  };
}
export type Agenda = Awaited<ReturnType<typeof agenda>>;
