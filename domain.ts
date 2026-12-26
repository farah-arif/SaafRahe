import { causes, finances, visits, dueDates } from "./outcomes.ts";
import { randomBytes, randomInt } from "node:crypto";
import { z } from "zod";
export const day = 86400000,
  hour = 3600000,
  start = Date.parse("2026-06-10T05:00:00Z");
export const localDate = (n: number) =>
  new Date(n + 5 * hour).toISOString().slice(0, 10);
export const places = ["Qalandaria Park entrance", "Adjacent street"] as const;
export const materials = [
  "Mixed",
  "Recyclable",
  "Organic",
  "Sharps",
  "Medical",
  "Chemical",
  "Unknown",
] as const;
export const people = [
  ["sana", "Resident"],
  ["omar", "Coordinator"],
  ["ali", "Worker"],
  ["noor", "Worker"],
  ["bilal", "Applicant"],
  ["hina", "Auditor"],
  ["sadia", "Auditor"],
  ["zara", "Resident"],
];
export const fleet: any = {
  ali: { vehicle: "K-17", alias: "Cedar", approved: true },
  noor: { vehicle: "K-22", alias: "Palm", approved: true },
  bilal: { approved: false },
};
export const facility = "Harbor Recovery";
export const register = ["HR100", "HR200", "HR300", "HR400"].map(
  (number, i) => ({
    number,
    facility,
    date: localDate(start - (i === 0 ? day : 0)),
    vehicle: i === 2 ? "K-90" : "K-17",
    kg: 40,
  }),
);
// The independent demo register includes a two-stop load and later return trips.
register.push(
  {
    number: "HR500",
    facility,
    date: localDate(start),
    vehicle: "K-17",
    kg: 80,
  },
  {
    number: "HR600",
    facility,
    date: localDate(start),
    vehicle: "K-22",
    kg: 40,
  },
  ...[1, 2, 3, 7, 8, 14, 21].flatMap((n) =>
    ["K-17", "K-22"].map((vehicle, i) => ({
      number: "DAY" + n + (i ? "N" : "A"),
      facility,
      date: localDate(start + n * day),
      vehicle,
      kg: 40,
    })),
  ),
);
export const normalize = (s: string) => s.replace(/\s/g, "").toUpperCase();
export const ratio = (n: number, d: number) => (d ? n + "/" + d : "No data");
export const due = dueDates;
export const valid = (job: any, t: number) =>
  job && t >= job.from && t < job.until && t < job.expires;
export const matches = (r: any, j: any, date: string, kg: number) =>
  r &&
  r.vehicle === j.vehicle &&
  r.facility === j.facility &&
  r.date === date &&
  r.kg === kg;
export const warning =
  "Unable to verify. Keep your door closed. Do not hand over waste or money. Contact the coordinator through the app.";
export class Denied extends Error {
  constructor(
    message: string,
    public status = 409,
  ) {
    super(message);
  }
}
export function check(
  ok: any,
  msg = "Action unavailable at this stage",
  status = 409,
) {
  if (!ok) throw new Denied(msg, status);
}
const note = z.string().trim().min(3).max(180),
  id = z.string().regex(/^QP-\d{3,6}$/),
  basic = { id },
  reason = { id, reason: note };
const money = z.int().min(0).max(10000000);
const budgetSchema = z
  .strictObject({
    homes: z.int().min(1).max(100000),
    paying: z.int().min(0).max(100000),
    fee: money,
    backing: money,
    wages: money,
    transport: money,
    receiving: money,
    review: money,
    other: money,
  })
  .refine((b) => b.paying <= b.homes);
const causeNames = Object.keys(causes) as [string, ...string[]];
export const schemas: any = {
  service: z.strictObject({
    mode: z.enum(["Monitoring only", "Partner available"]),
    reason: note,
    reference: z.string().trim().max(50).optional(),
  }),
  budget: z.strictObject({ budget: budgetSchema }),
  participation: z
    .strictObject({
      invited: z.int().min(1).max(100000),
      enrolled: z.int().min(0).max(100000),
      seen: z.int().min(0).max(100000),
      onTime: z.int().min(0).max(100000),
      reason: note,
    })
    .refine(
      (b) =>
        b.onTime <= b.seen && b.seen <= b.enrolled && b.enrolled <= b.invited,
    ),
  investigate: z.strictObject({
    id,
    cause: z.enum(causeNames),
    reason: note,
    alternative: note,
    action: note,
    delay: z.int().min(1).max(720),
  }),
  validate: z.strictObject({
    ...reason,
    decision: z.enum(["Supported", "More evidence"]),
  }),
  implement: z.strictObject({
    ...reason,
    kind: z.enum(["Service change", "Observation only"]),
  }),
  spotcheck: z.strictObject({
    ...reason,
    result: z.enum(["Corroborated", "Discrepancy", "Inconclusive"]),
  }),
  renew: z.strictObject(reason),

  report: z.strictObject({
    place: z.enum(places),
    material: z.enum(materials),
    bags: z.int().min(1).max(100),
    note,
    source: z.enum(["App", "Phone", "In person"]),
    at: z.int(),
    link: id.optional(),
  }),
  assign: z.strictObject({
    id,
    worker: z.enum(["ali", "noor", "bilal"]),
    partner: z.enum(["Green Route", "None"]),
    facility: z.enum([facility, "Declined", "None"]),
    delay: z.int().min(0).max(168),
    reason: note,
  }),
  cancel: z.strictObject({
    ...reason,
    kind: z.enum(["Missed", "Safety cancellation"]),
  }),
  support: z.strictObject(reason),
  arrive: z.strictObject(basic),
  collect: z.strictObject({
    id,
    kg: z.number().positive().max(500),
    source: z.enum(["Estimated", "Measured"]),
    separated: z.boolean().nullable(),
  }),
  ticket: z.strictObject({
    id,
    number: z
      .string()
      .regex(/^[A-Za-z0-9 -]{2,30}$/)
      .refine((x) => normalize(x).length >= 2),
    stops: z.array(id).max(8).optional(),
    kg: z.number().positive().max(500),
    reason: note,
  }),
  approve: z.strictObject(reason),
  reject: z.strictObject(reason),
  appeal: z.strictObject(reason),
  concern: z.strictObject(reason),
  resolve: z.strictObject(reason),
  baseline: z.strictObject(basic),
  inspect: z.strictObject({
    id,
    slot: z.enum([...visits, "Extra", "Review", "Survey"]),
    cycle: z.enum(["Baseline", "Intervention"]).optional(),
    result: z.enum(["Clean", "Waste returned"]),
    adjacent: z.enum(["Clean", "Waste returned", "Unknown"]),
  }),
  advance: z.strictObject({
    id,
    hours: z.enum([
      "1",
      "12",
      "24",
      "48",
      "120",
      "144",
      "168",
      "552",
      "720",
      "1440",
    ]),
  }),
  plan: z.strictObject({ id, reason: note, delay: z.int().min(1).max(168) }),
};
export function initial() {
  return {
    now: start,
    service: {
      mode: "Partner available",
      reason: "Fictional partner and receiving agreement",
      reference: "",
      at: start,
    },
    permit: {
      approved: true,
      until: start + 30 * day,
      places: [...places],
      materials: materials.slice(0, 3),
      vehicles: ["K-17", "K-22"],
      accepting: true,
    },
    cases: [] as any[],
    missed: start - day,
  };
}
export function canFund(s: any) {
  return (
    !!s.budget && finances(s.budget).cost > 0 && finances(s.budget).balance >= 0
  );
}
export function pauseReason(s: any) {
  if (s.service?.mode === "Monitoring only")
    return "Partner or destination unavailable";
  if (!s.permit.approved || !s.permit.accepting || s.now >= s.permit.until)
    return "Permit expired or destination unavailable";
  if (!canFund(s)) return "Funding required";
  return "";
}
function withdraw(s: any) {
  for (const x of s.cases) {
    if (!x.job || x.collected) continue;
    x.commitments.at(-1).closed = "Service paused";
    delete x.job;
    x.pickup = "Service paused";
  }
}
export function authorize(s: any, j: any, c: any, t: number) {
  check(
    s.service?.mode !== "Monitoring only",
    "Monitoring only. Collection is unavailable.",
  );
  check(canFund(s), "Blocked — save a funded monthly scenario first.");
  const p = s.permit;
  check(
    !c.hazard,
    "Keep your distance. Do not handle it. Specialist review required.",
  );
  const prefix = "Blocked — authorized collection or destination missing. ";
  check(
    fleet[j.worker]?.approved &&
      p.approved &&
      j.partner === "Green Route" &&
      p.vehicles.includes(j.vehicle) &&
      p.places.includes(c.place) &&
      p.materials.includes(c.material) &&
      t < p.until,
    prefix + "Check worker, vehicle and permit coverage with the coordinator.",
  );
  check(
    j.facility === facility && p.accepting,
    prefix + "Confirm an accepting facility.",
  );
}
export function locate(s: any, u: any, id: string) {
  const c = s.cases.find((x: any) => x.id === id);
  check(
    c &&
      (u.role === "Coordinator" ||
        u.role === "Auditor" ||
        (u.role === "Worker" &&
          c.job?.worker === u.name &&
          c.disposal !== "Verified") ||
        (u.role === "Resident" && c.reports.some((r: any) => r.by === u.name))),
    "Case unavailable",
    403,
  );
  return c;
}
export const state = (c: any) =>
  c
    ? [
        c.pickup,
        c.recheck?.flagged ? "Disputed" : c.disposal,
        c.site,
        c.review ? "Review open" : "",
        c.recheck && !c.recheck.closed ? "Second check due" : "",
      ]
        .filter(Boolean)
        .join(" / ")
    : "None";
export function newCase(
  s: any,
  place: string,
  material: string,
  parent?: string,
) {
  const hazard = !materials.slice(0, 3).some((m) => m === material);
  const c: any = {
    id: "QP-" + (101 + s.cases.length),
    place,
    material,
    parent,
    hazard,
    pickup: hazard ? "Specialist review" : "Reported",
    disposal: "Pending",
    site: parent ? "Waste returned" : "Unknown",
    reports: [],
    claims: [],
    checks: [],
    commitments: [],
    reviews: [],
    created: s.now,
  };
  s.cases.unshift(c);
  return c;
}
export function related(s: any, b: any) {
  return s.cases.find(
    (c: any) =>
      c.place === b.place &&
      Math.abs((c.observed ?? c.created) - b.at) <= 2 * hour &&
      (!c.baseline || b.at <= c.baseline),
  );
}
export function apply(
  s: any,
  u: any,
  a: string,
  b: any,
  reg?: any,
  used = false,
) {
  const t = s.now,
    role = u.role;
  const allow = (...roles: string[]) =>
    check(roles.includes(role), "Permission denied", 403);
  let c: any,
    detail = b.reason || "",
    evidence = "";
  if (["service", "budget", "participation"].includes(a)) {
    allow("Coordinator");
    if (a === "service") {
      check(s.service?.mode !== b.mode, "This mode is already active");
      if (b.mode === "Monitoring only") {
        withdraw(s);
      } else
        check(
          s.permit.approved && s.permit.accepting && s.permit.until > t,
          "Check permit and facility first",
        );
      s.service = { ...b, at: t, by: u.name };
      detail = b.mode + " · " + detail;
    }
    if (a === "budget") {
      s.budget = b.budget;
      if (!canFund(s)) withdraw(s);
      const f = finances(b.budget);
      detail =
        "Monthly scenario · PKR " +
        f.income +
        " income · PKR " +
        f.cost +
        " costs · " +
        b.budget.paying +
        " of " +
        b.budget.homes +
        " contributors";
    }
    if (a === "participation") {
      s.participation = { ...b, at: t };
      detail =
        "Voluntary sample · " +
        b.enrolled +
        "/" +
        b.invited +
        " enrolled · " +
        b.onTime +
        "/" +
        b.seen +
        " observed on time · " +
        detail;
    }
    return { c: null, detail, evidence: JSON.stringify(b) };
  }
  if (a === "report") {
    allow("Resident", "Coordinator");
    check(
      (role === "Resident") === (b.source === "App") &&
        b.at <= t &&
        b.at >= t - day,
      "Check observation time or source",
      400,
    );
    const existing = related(s, b);
    if (b.link) check(existing?.id === b.link, "Refresh the suggested case");
    c = existing || newCase(s, b.place, b.material);
    if (!existing) c.observed = b.at;
    if (c.clearedWithoutPickup && b.at > c.checks.at(-1).at) {
      c.clearedWithoutPickup = false;
      c.pickup = "Reported";
      c.site = "Unknown";
      c.needsInspection = true;
    }
    if (!materials.slice(0, 3).includes(b.material)) {
      c.hazard = true;
      if (c.job && !c.collected) {
        c.commitments.at(-1).closed = "Safety hold";
        delete c.job;
      }
      if (!c.collected) c.pickup = "Specialist review";
    }
    evidence = "Sample pile " + (c.reports.length + 1);
    c.reports.push({ ...b, by: u.name, evidence });
    detail = b.source + " observation · " + b.bags + " bags";
    const prior = s.cases.find(
      (v: any) =>
        v !== c && v.place === c.place && v.collected && v.collected.at < b.at,
    );
    if (prior && !existing) {
      c.needsInspection = true;
      c.possible = prior.id;
      detail += " · Inspect before classifying";
    }
  } else {
    c = locate(s, u, b.id);
    const j = c.job;
    if (j) c.commitments[c.commitments.length - 1] = j;
    if (c.review) c.reviews[c.reviews.length - 1] = c.review;
    switch (a) {
      case "assign": {
        allow("Coordinator");
        check(
          !c.needsInspection,
          "Inspect this report before scheduling another pickup",
        );
        check(!c.collected && !c.clearedWithoutPickup);
        const from = t + b.delay * hour;
        const job = {
          worker: b.worker,
          ...fleet[b.worker],
          partner: b.partner,
          facility: b.facility,
          from,
          until: from + 2 * hour,
          expires: from + hour,
          code: randomBytes(6).toString("hex").toUpperCase(),
          by: u.name,
        };
        authorize(s, job, c, job.until - 1);
        if (j) {
          j.closed = t >= j.until ? "Missed" : "Reassigned";
          if (j.closed === "Missed") s.missed = t;
        }
        c.job = job;
        c.commitments.push(job);
        c.pickup = "Scheduled";
        detail = (j ? "Reassigned" : "Assigned") + " · " + detail;
        break;
      }
      case "renew":
        allow("Coordinator");
        check(
          j && !c.collected && t >= j.expires && t < j.until,
          "Only expired references in an open window can be renewed",
        );
        authorize(s, j, c, t);
        j.code = randomBytes(6).toString("hex").toUpperCase();
        j.expires = j.until;
        detail = "New reference issued · " + detail;
        break;
      case "support":
      case "cancel":
        allow(a === "support" ? "Worker" : "Coordinator");
        check(j && !c.collected);
        if (b.kind === "Missed") {
          check(t >= j.until, "Window still open");
          s.missed = t;
        }
        j.closed = b.kind || "Support requested";
        c.pickup = j.closed;
        delete c.job;
        detail = c.pickup + " · " + detail;
        break;
      case "arrive":
      case "collect":
        allow("Worker");
        check(j && !c.collected);
        authorize(s, j, c, t);
        check(
          t >= j.from && t < j.until,
          "Outside pickup window. Contact coordinator.",
        );
        check(
          valid(j, t),
          "Reference expired. Request a new check from the coordinator.",
        );
        if (a === "arrive") {
          check(!j.arrived);
          j.arrived = t;
          c.pickup = "Arrived";
          break;
        }
        check(j.arrived);
        c.collected = { ...b, at: t };
        c.pickup = "Collected";
        evidence = "Sample before + after";
        detail = b.kg + " kg · " + b.source;
        break;
      case "ticket": {
        allow("Worker");
        check(c.collected && ["Pending", "Review"].includes(c.disposal));
        const number = normalize(b.number),
          date = localDate(c.collected.at);
        const ids: string[] = [c.id, ...(b.stops || [])];
        check(new Set(ids).size === ids.length, "Each stop must be unique");
        const stops = ids.map((id) => locate(s, u, id));
        for (const v of stops) {
          check(
            v.material === c.material &&
              v.collected &&
              !v.hazard &&
              ["Pending", "Review"].includes(v.disposal) &&
              v.job.vehicle === j.vehicle &&
              v.job.facility === j.facility &&
              localDate(v.collected.at) === date,
            "Stops must be eligible for the same vehicle, date and facility",
          );
          if (stops.length > 1)
            check(
              v.collected.source === "Measured",
              "Use measured stop weights for shared loads",
            );
        }
        const sum = stops.reduce((n, v) => n + v.collected.kg, 0);
        const result = used
          ? "Already used · independent review"
          : matches(reg, j, date, b.kg) && Math.abs(sum - b.kg) < 1e-8
            ? "Matched"
            : "Register or weight mismatch";
        for (const v of result === "Matched" ? stops : [c]) {
          v.claims.push({
            number,
            date,
            kg: b.kg,
            result,
            reason: b.reason,
            by: u.name,
            stops: ids,
            allocations: stops.map((x) => ({ id: x.id, kg: x.collected.kg })),
          });
          v.disposal = result === "Matched" ? "Awaiting audit" : "Review";
        }
        detail = result + " · " + detail;
        evidence = number;
        break;
      }
      case "approve":
      case "reject": {
        allow("Auditor");
        const claim = c.claims.at(-1);
        check(c.disposal === "Awaiting audit" && claim?.result === "Matched");
        const stops = (claim.stops || [c.id]).map((id: string) =>
          locate(s, u, id),
        );
        const sample =
          a === "approve" &&
          (randomInt(4) === 0 ||
            stops.length > 1 ||
            stops.some((v: any) => v.claims.length > 1));
        for (const v of stops) {
          check(
            v.disposal === "Awaiting audit" &&
              v.claims.at(-1)?.number === claim.number &&
              u.name !== v.job.worker &&
              u.name !== v.job.by,
          );
          if (a === "approve") check(!v.hazard, "Specialist review required");
        }
        for (const v of stops) {
          v.disposal = a === "approve" ? "Verified" : "Review";
          Object.assign(v.claims.at(-1), {
            decision: detail,
            reviewer: u.name,
            at: t,
          });
          if (sample)
            v.recheck = {
              assigned: t,
              first: u.name,
              reason:
                stops.length > 1
                  ? "Shared load"
                  : v.claims.length > 1
                    ? "Corrected ticket"
                    : "Random sample",
              history: [],
            };
        }
        evidence = claim.number;
        break;
      }
      case "spotcheck": {
        allow("Auditor");
        const receipt = c.claims.at(-1);
        const stops = (receipt?.stops ?? [c.id]).map((id: string) =>
          locate(s, u, id),
        );
        // A receipt is one piece of evidence, even when several stops share it.
        for (const v of stops)
          check(
            v.recheck &&
              !v.recheck.closed &&
              v.recheck.first !== u.name &&
              v.claims.at(-1)?.number === receipt?.number,
            "A different auditor must check this load",
            403,
          );
        for (const v of stops) {
          v.recheck.history.push({
            by: u.name,
            at: t,
            reason: detail,
            result: b.result,
          });
          v.recheck.closed = b.result === "Corroborated";
          v.recheck.flagged = !v.recheck.closed;
        }
        evidence = receipt.number;
        detail = b.result + " · " + detail;
        break;
      }
      case "appeal":
      case "concern":
        allow(...(a === "appeal" ? ["Worker"] : ["Resident", "Coordinator"]));
        check(!c.review, "Review already open");
        c.review = { by: u.name, reason: detail, type: a };
        c.reviews.push(c.review);
        detail = "Private review opened";
        break;
      case "resolve":
        allow("Auditor");
        check(c.review && c.review.by !== u.name);
        c.review.outcome = detail;
        c.review.reviewedBy = u.name;
        delete c.review;
        break;
      case "baseline":
        allow("Auditor");
        check(c.collected && !c.baseline && !c.hazard);
        c.baseline = t;
        c.site = "Clean";
        c.needsInspection = false;
        evidence = "Independent clean observation";
        break;
      case "advance":
        allow("Auditor");
        s.now += Number(b.hours) * hour;
        detail = "Simulation +" + b.hours + " hours";
        break;
      case "investigate": {
        allow("Coordinator");
        check(!c.hazard, "Specialist review required");
        const last = c.trials?.at(-1);
        check(
          !last ||
            last.decision === "More evidence" ||
            last.started ||
            t >= last.due,
          "An investigation is already open",
        );
        check(
          c.checks.length || c.parent || c.needsInspection,
          "Record a field observation first",
        );
        (c.trials ??= []).push({
          cause: b.cause,
          finding: detail,
          alternative: b.alternative,
          action: b.action,
          owner: u.name,
          at: t,
          due: t + b.delay * hour,
        });
        detail = "Investigation · " + b.cause + " · " + detail;
        evidence = b.action + " · Alternative · " + b.alternative;
        break;
      }
      case "validate": {
        allow("Auditor");
        const f = c.trials?.at(-1);
        check(f && !f.decision && f.owner !== u.name && !c.hazard);
        check(
          b.decision !== "Supported" || f.cause !== "Unknown",
          "Keep investigating an unknown cause",
        );
        Object.assign(f, {
          decision: b.decision,
          reviewedBy: u.name,
          reviewed: t,
          reviewNote: detail,
        });
        detail = b.decision + " · " + detail;
        break;
      }
      case "implement": {
        allow("Coordinator");
        const f = c.trials?.at(-1);
        check(
          f?.owner === u.name &&
            f.decision === "Supported" &&
            !f.started &&
            !c.hazard,
          "Independent evidence review required",
        );
        if (b.kind === "Service change") {
          check(
            !c.needsInspection && c.checks.length > 0,
            "A field visit is required before a service change",
          );
          check(
            s.service?.mode !== "Monitoring only" &&
              s.permit.approved &&
              s.permit.accepting &&
              t < s.permit.until &&
              s.permit.places.includes(c.place) &&
              s.permit.materials.includes(c.material),
            "Service unavailable. Observation only.",
          );
          check(
            s.budget &&
              finances(s.budget).cost > 0 &&
              finances(s.budget).balance >= 0,
            "Save a funded monthly scenario first",
          );
          f.budget = { ...s.budget };
        }
        Object.assign(f, {
          kind: b.kind,
          started: t,
          implementation: detail,
          firstCheck: c.checks.length,
        });
        detail = b.kind + " · " + detail;
        break;
      }
      case "plan":
        allow("Coordinator");
        check(c.parent && !c.plan);
        c.plan = { owner: u.name, action: detail, due: t + b.delay * hour };
        break;
      case "inspect": {
        allow("Auditor");
        const slot = b.slot;
        const trial = b.cycle === "Intervention" ? c.trials?.at(-1) : undefined;
        if (b.cycle === "Intervention")
          check(trial?.started, "Record implementation first");
        const base = trial?.started ?? c.baseline;
        if (slot === "Review") check(!trial && c.plan && t >= c.plan.due);
        else if (slot === "Survey") check(!trial, "Use a baseline survey");
        else {
          check(base && t > base, "Advance time after the baseline");
          if (slot !== "Extra") {
            const idx = visits.indexOf(slot),
              time = due(base)[idx];
            check(
              idx >= 0 && t >= time && t < time + day,
              "Visit outside its day. Use an extra visit for current evidence.",
            );
          }
        }
        const previous = trial
          ? c.checks
              .slice(trial.firstCheck)
              .filter((v: any) => v.cycle === "Intervention")
          : c.checks.filter((v: any) => v.cycle !== "Intervention");
        check(
          ["Extra", "Survey"].includes(slot) ||
            !previous.some((x: any) => x.slot === slot),
          "This visit is already recorded",
        );
        check(
          !c.checks.some(
            (x: any) =>
              x.at === t &&
              x.slot === slot &&
              (x.cycle || "Baseline") === (b.cycle || "Baseline"),
          ),
          "Visit already recorded at this time",
        );
        evidence = "Sample site inspection";
        detail = slot + " · " + b.result + " · Nearby: " + b.adjacent;
        c.checks.push({ ...b, at: t, evidence });
        c.site = b.result;
        if (!c.collected && !c.hazard && b.result === "Clean") {
          if (c.job) {
            c.commitments.at(-1).closed = "Observed clear";
            delete c.job;
          }
          c.clearedWithoutPickup = true;
          c.pickup = "No pickup needed";
        } else if (c.clearedWithoutPickup && b.result === "Waste returned") {
          c.clearedWithoutPickup = false;
          c.pickup = c.hazard ? "Specialist review" : "Reported";
        }
        if (slot === "Survey" && c.needsInspection) {
          c.needsInspection = false;
          const prior = s.cases.find((x: any) => x.id === c.possible);
          if (
            prior?.baseline &&
            c.observed > prior.baseline &&
            b.result === "Waste returned" &&
            !prior.child
          ) {
            prior.child = c.id;
            c.parent = prior.id;
          }
        }
        if (
          b.result === "Waste returned" &&
          c.baseline &&
          !c.child &&
          !c.hazard &&
          t > c.baseline
        ) {
          const child =
            s.cases.find(
              (x: any) => x.possible === c.id && x.observed > c.baseline,
            ) || newCase(s, c.place, "Mixed", c.id);
          child.parent = c.id;
          child.needsInspection = false;
          if (!child.baseline) child.site = "Waste returned";
          c.child = child.id;
          child.evidence = evidence;
          child.hypothesis =
            s.missed && s.missed < t && t - s.missed <= 7 * day
              ? "Possible schedule gap · low confidence. Nearby missed pickup. Check schedule. Alternative: new dumping."
              : "Cause unknown · interview coordinator. Alternative: new dumping.";
          detail += " · Linked " + child.id;
        }
        if (b.result === "Clean" && b.adjacent === "Waste returned")
          c.hypothesis =
            "Possible displacement · low confidence. Alternative: unrelated dumping. Inspect adjacent street.";
        break;
      }
      default:
        throw new Denied("Unknown action", 400);
    }
  }
  return { c, detail, evidence };
}
