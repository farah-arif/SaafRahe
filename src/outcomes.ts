import { localDay, clear, dirty, delays, type Visit } from "./model.ts";
export type Reading = Pick<Visit, "main" | "near" | "at" | "site" | "source">;
// Use completed Karachi dates. A negative result anywhere in the pair overrides green.
export function score(
  site: string,
  rows: Reading[],
  first: number,
  length: number,
  source: Reading["source"] = "audit",
) {
  const daily = new Map<number, number>();
  const nearby = new Set<number>();
  for (const row of rows) {
    const d = localDay(row.at);
    if (
      row.site !== site ||
      row.source !== source ||
      d < first ||
      d >= first + length
    )
      continue;
    if (row.near === "waste") nearby.add(d);
    if (dirty(row)) daily.set(d, 0);
    else if (clear(row) && !daily.has(d)) daily.set(d, 1);
  }
  const checked = daily.size;
  const good = [...daily.values()].reduce((a, b) => a + b, 0);
  return {
    first,
    length,
    checked,
    good,
    unknown: length - checked,
    nearby: nearby.size,
    percent: checked ? Math.round((100 * good) / checked) : null,
  };
}
export function summary(
  site: string,
  rows: Reading[],
  now: number,
  started?: number,
  closed?: number,
) {
  const today = localDay(now),
    begin = started === undefined ? undefined : localDay(started);
  const length =
    begin === undefined ? 0 : Math.max(0, Math.min(14, today - begin - 1));
  const compare =
    begin === undefined
      ? undefined
      : {
          before: score(site, rows, begin - length, length),
          after: score(site, rows, begin + 1, length),
          started: started!,
        };
  const anchor = Math.max(started ?? 0, closed ?? 0);
  const seen = anchor
    ? rows
        .filter(
          (v) =>
            v.site === site &&
            v.source === "audit" &&
            localDay(v.at) > localDay(anchor) &&
            v.at <= now &&
            localDay(v.at) <= localDay(anchor) + 90 &&
            dirty(v),
        )
        .map((v) => localDay(v.at) - localDay(anchor))
    : [];
  const firstWaste = seen.length ? Math.min(...seen) : null;
  const checks = !anchor
    ? []
    : delays.map((offset) => {
        const date = localDay(anchor) + offset;
        const s = score(site, rows, date, 1);
        const state =
          date > today
            ? "future"
            : s.checked
              ? s.good
                ? "clear"
                : "waste"
              : date === today
                ? "due"
                : "unknown";
        return { offset, date, state };
      });
  return {
    firstWaste,
    recent: score(site, rows, today - 28, 28),
    community: score(site, rows, today - 28, 28, "community"),
    compare,
    checks,
  };
}
