// Pure rules used by the preview UI and the authoritative server calculation.
const dayMs = 86400000;
export const visits = ["24h", "7d", "30d", "90d"] as const;
export const offsets = [1, 7, 30, 90];
export const dueDates = (at: number) => offsets.map((n) => at + n * dayMs);
export const causes = {
  "Missed route":
    "Agree a replacement window with the route operator and check actual arrivals.",
  "Unserved lane":
    "Agree coverage for the missed lane and confirm an accepting destination.",
  Overflow:
    "Adjust bin capacity or collection frequency and compare fill levels.",
  "Residual waste":
    "Arrange an authorized handover for what remains after sorting.",
  "Shop waste": "Coordinate a collection window with participating shops.",
  "Scattered litter": "Test covered storage and inspect surrounding streets.",
  Affordability: "Trial subsidized coverage and check voluntary take-up.",
  Unknown:
    "Observe both locations at matched times and interview the route operator.",
} as const;
export const expenseNames = {
  wages: "Worker pay",
  transport: "Transport and fuel",
  receiving: "Disposal fees",
  review: "Independent checks",
  other: "Equipment and other costs",
};
export type Budget = Record<
  keyof typeof expenseNames | "homes" | "paying" | "fee" | "backing",
  number
>;
export function finances(b: Budget) {
  const cost = b.wages + b.transport + b.receiving + b.review + b.other;
  const income = b.fee * b.paying + b.backing;
  const need = Math.max(0, cost - b.backing);
  const minimum = need === 0 ? 0 : b.fee === 0 ? null : Math.ceil(need / b.fee);
  return { cost, income, balance: income - cost, minimum };
}
export type Reading = {
  at: number;
  slot: string;
  result: string;
  adjacent?: string;
};
export const problem = (v: Reading) =>
  v.result === "Waste returned" || v.adjacent === "Waste returned";
export const paired = (v: Reading) =>
  ["Clean", "Waste returned"].includes(v.adjacent ?? "");
export const clearPair = (v: Reading) =>
  v.result === "Clean" && v.adjacent === "Clean";
export function schedule(base: number, checks: Reading[], now: number) {
  return dueDates(base).map((at, i) => {
    const record = checks.find((v) => v.slot === visits[i]);
    return {
      slot: visits[i],
      at,
      record,
      missing: !record && at <= now,
      open: !record && now >= at && now < at + dayMs,
    };
  });
}
export function observed(c: any, now: number) {
  const dates = c.baseline
    ? schedule(
        c.baseline,
        c.checks.filter((v: any) => v.cycle !== "Intervention"),
        now,
      )
    : [];
  const checks: Reading[] = c.checks;
  const returned = checks.some((v) => v.result === "Waste returned");
  const nearby = checks.some((v) => v.adjacent === "Waste returned");
  const missing = dates.filter((d) => d.missing).length;
  const unknown = checks.filter((v) => !paired(v)).length;
  return {
    returned,
    nearby,
    missing,
    unknown,
    status:
      returned || nearby || c.site === "Waste returned" || c.child
        ? "Unresolved"
        : !checks.length || missing || unknown
          ? "Insufficient evidence"
          : "Clear at observed visits",
    last: checks.at(-1),
    dates,
  };
}
// A favorable checkpoint never overrides an intervening return. A clean day is
// counted once, even when several people visited. Prior cycles stay in history.
export function trialSummary(c: any, cases: any[], now: number) {
  const trial = c.trials?.at(-1);
  if (!trial?.started) return;
  const pair = ["Adjacent street", "Qalandaria Park entrance"];
  const local = cases.filter((x) => x.place === c.place || (pair.includes(c.place) && pair.includes(x.place)));
  const records: Reading[] = local.flatMap((x) => x.checks);
  const all = records.filter((v) => v.at > trial.started && v.at <= now);
  const span = Math.min(now - trial.started, 7 * dayMs);
  const before = observationSummary(
    records.filter((v) => v.at > trial.started - span && v.at <= trial.started),
  );
  const after = observationSummary(
    all.filter((v) => v.at <= trial.started + span),
  );
  const scheduleForTrial = schedule(
    trial.started,
    c.checks
      .slice(trial.firstCheck)
      .filter((v: Reading & { cycle?: string }) => v.cycle === "Intervention"),
    now,
  );
  const out = all.some(problem);
  const gap =
    all.some((v) => !paired(v)) || scheduleForTrial.some((d) => d.missing);
  const openReport = local.some(
    (x) =>
      x.reports.some((r: any) => r.at > trial.started) &&
      !x.baseline &&
      !x.clearedWithoutPickup,
  );
  const byDay = new Map<number, boolean>();
  for (const v of all) {
    const day = Math.floor((v.at - trial.started) / dayMs);
    if (day >= 1 && day <= 90 && (paired(v) || problem(v)))
      byDay.set(day, byDay.get(day) !== false && clearPair(v));
  }
  const days = [...byDay.values()].filter(Boolean).length;
  const checked = byDay.size;
  const unknown = Math.max(
    0,
    Math.min(90, Math.floor((now - trial.started) / dayMs)) - checked,
  );
  const status = out
    ? "Waste seen again"
    : openReport
      ? "Report needs inspection"
      : gap
        ? "Evidence incomplete"
        : all.length
          ? "Clear at sampled visits"
          : "Awaiting first visit";
  return {
    status,
    days,
    checked,
    unknown,
    before,
    after,
    span,
    visits: all.length,
    dates: scheduleForTrial,
    out,
    openReport,
    gap,
  };
}
export function indicators(all: any[], now: number) {
  const checks: Reading[] = all.flatMap((c) => c.checks);
  const known = checks.filter(paired);
  const daySeven = known.filter((x) => x.slot === "7d");
  const ratio = (n: number, d: number) => (d ? n + "/" + d : "No data");
  const cycles = all
    .filter((c) => c.trials?.at(-1)?.kind === "Service change")
    .map((c) => trialSummary(c, all, now))
    .filter((x) => !!x);
  return {
    "Uninspected reports": all.filter(
      (c) =>
        !c.baseline &&
        !c.clearedWithoutPickup &&
        c.reports.length &&
        !c.checks.length,
    ).length,
    "Both clear / paired visits": ratio(
      known.filter(clearPair).length,
      known.length,
    ),
    "Day 7 both clear / paired": ratio(
      daySeven.filter(clearPair).length,
      daySeven.length,
    ),
    "Returns observed": checks.filter((x) => x.result === "Waste returned")
      .length,
    "Nearby waste sightings": checks.filter(
      (v) => v.adjacent === "Waste returned",
    ).length,
    "Nearby unknown": checks.length - known.length,
    "Unresolved concerns": all.filter((c) => !!c.review).length,
    "Second checks outstanding": all.filter(
      (c) => c.recheck && !c.recheck.closed,
    ).length,
    "Both clear on checked days / trials": ratio(
      cycles.filter((t) => t.checked && t.status === "Clear at sampled visits")
        .length,
      cycles.length,
    ),
  };
}

// Descriptive evidence only. No geocoding, person-level scoring or forecast.
export function observationSummary(rows: Reading[]) {
  const known = rows.filter(paired);
  const clear = known.filter(clearPair).length;
  return {
    clear,
    paired: known.length,
    missing: rows.length - known.length,
    rate: known.length ? clear + "/" + known.length : "No data",
  };
}
export function routeOptions(cases: any[], paused: boolean) {
  if (paused) return [];
  const jobs = cases.filter(
    (c) =>
      !c.hazard &&
      !c.needsInspection &&
      !c.clearedWithoutPickup &&
      !c.collected &&
      !c.job &&
      c.pickup === "Reported",
  );
  const options = [];
  for (const material of ["Mixed", "Recyclable", "Organic"]) {
    const pick = (place: string) =>
      jobs.find((c) => c.material === material && c.place === place);
    const a = pick("Qalandaria Park entrance"),
      b = pick("Adjacent street");
    if (a && b) options.push({ material, gate: a.id, street: b.id });
  }
  return options;
}
