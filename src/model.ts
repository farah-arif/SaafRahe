import { z } from "zod";
export const roles = ["resident", "coordinator", "worker", "auditor"] as const;
export type Role = (typeof roles)[number];
export type Actor = { name: string; role: Role };
export const accountName = z.string().regex(/^[a-z][a-z0-9_-]{2,31}$/);
const id = z.uuid(),
  label = z.string().trim().min(2).max(80),
  note = z.string().trim().min(5).max(240);
const coord = {
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
};
const proof = {
  image: z.string().max(1100000).optional(),
  consent: z.literal(true).optional(),
  gps: z
    .strictObject({ ...coord, accuracy: z.number().positive().max(50000) })
    .optional(),
};
export const states = ["clear", "waste", "unknown"] as const;
export const routes = [
  "missed",
  "late",
  "onTime",
  "unconfirmed",
  "unserved",
] as const;
export const causes = [
  "timing",
  "coverage",
  "overflow",
  "storage",
  "other",
] as const;
export const channels = ["app", "phone", "inPerson"] as const;
const pair = { main: z.enum(states), near: z.enum(states) };
const site = { site: id },
  active = { ...site, caseId: id, revision: id };
const visit = { ...site, ...pair, ...proof };
const ref = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9][A-Za-z0-9 /_-]{1,48}$/);
export const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("site"),
    name: label,
    nearby: label,
    area: label,
    schedule: label,
    point: z.strictObject(coord).optional(),
  }),
  z.strictObject({
    action: z.literal("publish"),
    ...site,
    enabled: z.boolean(),
  }),
  z.strictObject({
    action: z.literal("observe"),
    ...visit,
    hazard: z.boolean(),
    channel: z.enum(channels),
  }),
  z.strictObject({
    action: z.literal("audit"),
    ...visit,
    revision: id.nullable(),
    specialistRef: ref.optional(),
  }),
  z.strictObject({
    action: z.literal("refer"),
    ...active,
    route: z.enum(routes),
    authority: z.enum(["SSWMB", "KMC", "operator", "specialist"]),
    reference: ref.optional(),
    result: z.enum(["filed", "noAnswer", "followed", "claimedClear"]),
  }),
  z.strictObject({
    action: z.literal("assign"),
    ...active,
    worker: accountName,
    vehicle: label,
    permit: ref,
    starts: z.int().nonnegative(),
  }),
  z.strictObject({
    action: z.literal("work"),
    ...active,
    result: z.enum(["collected", "unsafe", "declined"]),
    ...proof,
  }),
  z.strictObject({
    action: z.literal("review"),
    ...site,
    caseId: id,
    reason: note,
  }),
  z.strictObject({
    action: z.literal("resolve"),
    ...site,
    ticket: id,
    outcome: note,
  }),
  z.strictObject({
    action: z.literal("propose"),
    ...site,
    route: z.enum(routes),
    cause: z.enum(causes),
    evidence: note,
    alternative: note,
    change: note,
  }),
  z.strictObject({
    action: z.literal("decide"),
    ...site,
    trial: id,
    accept: z.boolean(),
    reason: note,
  }),
  z.strictObject({
    action: z.literal("implement"),
    ...site,
    trial: id,
    done: note,
    expense: z.int().min(0).max(10000000),
  }),
  z.strictObject({ action: z.literal("withdraw"), ...site, photo: id }),
]);
export type Command = z.infer<typeof command>;
export type Action = Command["action"];
export type Input<A extends Action> = Extract<Command, { action: A }>;
export type Site = Omit<Input<"site">, "action"> & {
  _id: string;
  published: boolean;
  created: number;
  version?: number;
};
export type Job = {
  worker: string;
  vehicle: string;
  permit: string;
  start: number;
  end: number;
  code: string;
};
export type Case = {
  _id: string;
  site: string;
  opened: number;
  last: number;
  active: boolean;
  revision: string;
  hazard: boolean;
  parent?: string;
  closed?: number;
  reports: number;
  job?: Job;
  assigned?: string;
  due: number;
  status: "open" | "referred" | "toCheck" | "assigned" | "closed" | "hold";
  route?: (typeof routes)[number];
  authority?: Input<"refer">["authority"];
  reference?: string;
  lastContact?: number;
  contactResult?: Input<"refer">["result"];
};
export type Visit = {
  _id: string;
  site: string;
  at: number;
  main: (typeof states)[number];
  near: (typeof states)[number];
  source: "audit" | "community";
  channel: (typeof channels)[number];
  sample: boolean;
  proximity?: string;
  photo?: string;
  caseId?: string;
};
export type Trial = Omit<Input<"propose">, "action"> & {
  _id: string;
  at: number;
  stage: "proposed" | "approved" | "rejected" | "live";
  reason?: string;
  started?: number;
  done?: string;
  expense?: number;
};
export type Review = {
  _id: string;
  site: string;
  caseId: string;
  by: string;
  at: number;
  reason: string;
  outcome?: string;
};
export type Event = {
  _id: string;
  site: string;
  at: number;
  action: Action;
  caseId?: string;
  by: string;
  detail?: string;
  photo?: string;
};
export class Issue extends Error {
  status: number;
  constructor(code: string, status = 409) {
    super(code);
    this.status = status;
  }
}
export function ensure(
  test: unknown,
  code = "stale",
  status = 409,
): asserts test {
  if (!test) throw new Issue(code, status);
}
export const day = 86400000;
export const hour = 3600000;
export const localDay = (t: number) => Math.floor((t + 5 * hour) / day);
export const midnight = (n: number) => n * day - 5 * hour;
export const delays = [1, 7, 30, 90];
export const dirty = (v: Pick<Visit, "main" | "near">) =>
  v.main === "waste" || v.near === "waste";
export const clear = (v: Pick<Visit, "main" | "near">) =>
  v.main === "clear" && v.near === "clear";
