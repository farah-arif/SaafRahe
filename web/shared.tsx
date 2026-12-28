import { useState, type ReactNode } from "react";
import { Camera, LocateFixed, CheckCircle2 } from "lucide-react";
import type { Detail } from "../src/views.ts";
export let ur = localStorage.getItem("lang") !== "en";
export function language(next: boolean) {
  ur = next;
  document.documentElement.lang = ur ? "ur" : "en";
  document.documentElement.dir = ur ? "rtl" : "ltr";
  localStorage.setItem("lang", ur ? "ur" : "en");
}
language(ur);
export const t = (a: string, b: string) => (ur ? a : b);
export function title(s: string) {
  const dict: Record<string, [string, string]> = {
    cleanup: ["صفائی", "Cleanup"],
    change: ["تبدیلی", "Change"],
    sample: ["اچانک معائنہ", "Spot check"],
    overdue: ["وقت گزر گیا", "Overdue"],
    resident: ["رہائشی", "Resident"],
    auditor: ["معائنہ کار", "Auditor"],
    coordinator: ["منتظم", "Coordinator"],
    worker: ["کارکن", "Worker"],
    open: ["صفائی درکار ہے", "Needs attention"],
    closed: ["دونوں جگہیں صاف ملیں", "Both clear at last check"],
    referred: ["شکایت درج یا رابطہ ہوا", "Contact logged"],
    assigned: ["ٹیم مقرر ہے", "Crew assigned"],
    hold: ["خطرہ ہے، دور رہیں", "Safety hold"],
    toCheck: ["دوبارہ دیکھیں", "Needs inspection"],
    clear: ["صاف ہے", "Clear"],
    waste: ["کچرا ہے", "Waste here"],
    unknown: ["معلوم نہیں", "Unknown"],
    due: ["آج دیکھیں", "Due today"],
    future: ["آئندہ", "Upcoming"],
    community: ["مقامی اطلاع", "Community"],
    audit: ["آزاد معائنہ", "Independent check"],
    app: ["ایپ", "App"],
    phone: ["فون", "Phone"],
    inPerson: ["بالمشافہ", "In person"],
    missed: ["گاڑی نہیں آئی", "Missed pickup"],
    late: ["دیر سے آئی", "Late"],
    onTime: ["وقت پر آئی", "On time"],
    unconfirmed: ["تصدیق نہیں ہوئی", "Unconfirmed"],
    unserved: ["سروس نہیں ہے", "No service"],
    operator: ["مقامی آپریٹر", "Local operator"],
    specialist: ["ماہر ٹیم", "Specialist"],
    filed: ["شکایت درج ہوئی", "Filed"],
    noAnswer: ["جواب نہیں ملا", "No answer"],
    followed: ["یاد دہانی ہوئی", "Followed up"],
    claimedClear: ["صفائی کا دعویٰ", "Reported cleared"],
    collected: ["کچرا اٹھایا", "Collected"],
    unsafe: ["خطرہ ہے", "Unsafe"],
    declined: ["کام سے انکار", "Declined"],
    coverage: ["گلی رہ گئی", "Route coverage"],
    timing: ["غلط وقت", "Timing"],
    overflow: ["ڈبہ بھر گیا", "Overflow"],
    storage: ["ذخیرہ", "Storage"],
    other: ["دوسری وجہ", "Other"],
    proposed: ["جائزہ باقی ہے", "Awaiting review"],
    approved: ["منظور", "Approved"],
    rejected: ["مزید ثبوت درکار ہیں", "More evidence needed"],
    live: ["تبدیلی نافذ ہو گئی", "Change in place"],
    observe: ["مقامی اطلاع", "Report"],
    site: ["نئی جگہ", "New site"],
    refer: ["رابطہ", "Contact"],
    assign: ["ذمہ داری دی", "Assigned"],
    work: ["کارکن کی اطلاع", "Worker update"],
    publish: ["اشاعت", "Visibility"],
    propose: ["تجویز", "Proposal"],
    decide: ["فیصلہ", "Decision"],
    implement: ["تبدیلی", "Change"],
    review: ["نجی درخواست", "Private request"],
    resolve: ["جواب", "Response"],
    withdraw: ["تصویر ہٹائی", "Photo removed"],
    near: ["جگہ کے قریب", "Nearby"],
    far: ["فاصلہ زیادہ ہے", "Outside area"],
    uncertain: ["مقام غیر یقینی", "Low precision"],
    published: ["عوامی", "Public"],
    hidden: ["نجی", "Hidden"],
  };
  return dict[s]?.[ur ? 0 : 1] ?? s;
}
export function message(code: string) {
  const errors: Record<string, [string, string]> = {
    login: [
      "نام یا پاس ورڈ درست نہیں۔",
      "Check the account name and password.",
    ],
    session: ["دوبارہ لاگ ان کریں۔", "Sign in again."],
    wait: ["ایک منٹ بعد کوشش کریں۔", "Wait a minute and retry."],
    origin: ["صفحہ دوبارہ کھولیں۔", "Reopen the configured site address."],
    invalid: ["تمام خانے چیک کریں۔", "Check the required values."],
    photo: [
      "چھوٹی اور واضح تصویر منتخب کریں اور اجازت دیں۔",
      "Choose a smaller JPEG, PNG or WebP photo and confirm consent.",
    ],
    specialist: [
      "ماہر ٹیم سے رابطہ اور کلیئرنس نمبر ضروری ہے۔ دور رہیں۔",
      "Keep away. A specialist referral and clearance reference are required.",
    ],
    reference: ["حوالہ نمبر ضروری ہے۔", "Enter a reference number."],
    permit: [
      "مقامی آپریٹر کا حوالہ اور اجازت ضروری ہے۔",
      "Log the local operator reference and authorization first.",
    ],
    noMatch: [
      "حوالہ درست نہیں یا وقت گزر گیا۔ رقم نہ دیں۔",
      "No current match. Do not pay.",
    ],
    worker: ["کارکن کا نام دیکھیں۔", "Check the worker account."],
    time: ["کام کا وقت چیک کریں۔", "Check the assignment window."],
    stale: [
      "ریکارڈ بدل گیا ہے۔ تازہ کریں۔",
      "This record changed. Refresh and check the latest report.",
    ],
    forbidden: ["آپ کو اجازت نہیں ہے۔", "This action is restricted."],
    baseline: [
      "پہلے آزاد معائنہ درج کریں۔",
      "Record a baseline inspection first.",
    ],
    pair: ["دو الگ جگہیں منتخب کریں۔", "Choose two different landmarks."],
    duplicate: ["ریکارڈ پہلے سے موجود ہے۔", "That record already exists."],
    trial: [
      "پچھلا جائزہ مکمل ہونے دیں۔",
      "The previous trial is still running.",
    ],
    location: [
      "مقام نہیں مل سکا۔ آپ پھر بھی اطلاع دے سکتے ہیں۔",
      "Location unavailable. You can still submit.",
    ],
    missing: ["ریکارڈ نہیں ملا۔", "Record unavailable."],
  };
  return (
    errors[code]?.[ur ? 0 : 1] ??
    t(
      "محفوظ ہونے کی تصدیق نہیں ہوئی۔ دوبارہ کوشش کریں۔",
      "Could not confirm save. Retry with the same details.",
    )
  );
}
export const date = (v: number) =>
  new Date(v).toLocaleString(ur ? "ur-PK" : "en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Karachi",
  });
export async function api<T>(
  path: string,
  body?: unknown,
  key?: string,
): Promise<T> {
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      "X-SaafRahe": "1",
      ...(key ? { "Idempotency-Key": key } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error ?? "retry");
  return result;
}
export type FormDataMap = Record<string, string>;
export type Send = (obj: Record<string, unknown>) => Promise<void>;
export function Form({
  children,
  submit,
  label,
}: {
  children: ReactNode;
  submit: (obj: FormDataMap) => Promise<void>;
  label: string;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = e.currentTarget;
        setBusy(true);
        setError("");
        try {
          await submit(Object.fromEntries(new FormData(form)) as FormDataMap);
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {error && (
        <div role="alert" className="warn">
          {message(error)}
        </div>
      )}
      <button className="primary" type="submit" disabled={busy}>
        {busy ? "…" : label}
      </button>
    </form>
  );
}
export function Field({
  name,
  label,
  optional = false,
  long = false,
  type = "text",
  min,
  max = 80,
  initial,
  pattern,
}: {
  name: string;
  label: string;
  optional?: boolean;
  long?: boolean;
  type?: string;
  min?: number;
  max?: number;
  initial?: string;
  pattern?: string;
}) {
  return (
    <label>
      {label}
      {long ? (
        <textarea
          dir="auto"
          name={name}
          minLength={5}
          maxLength={240}
          required={!optional}
        />
      ) : (
        <input
          name={name}
          dir="auto"
          required={!optional}
          type={type}
          minLength={min ?? (type === "text" ? 2 : undefined)}
          maxLength={max}
          min={type === "number" ? 0 : undefined}
          defaultValue={initial}
          pattern={pattern}
          autoComplete={
            name === "password"
              ? "current-password"
              : name === "name"
                ? "username"
                : "off"
          }
        />
      )}
    </label>
  );
}
export function Select({
  name,
  label,
  items,
  initial,
}: {
  name: string;
  label: string;
  items: readonly string[];
  initial?: string;
}) {
  return (
    <label>
      {label}
      <select name={name} required defaultValue={initial || ""}>
        <option disabled value="">
          {t("منتخب کریں", "Choose one")}
        </option>
        {items.map((x) => (
          <option value={x} key={x}>
            {title(x)}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Pages({
  page,
  more,
  go,
}: {
  page: number;
  more: boolean;
  go: (p: number) => void;
}) {
  if (!page && !more) return null;
  return (
    <div className="row">
      <button disabled={!page} onClick={() => go(page - 1)}>
        {t("پچھلا", "Previous")}
      </button>
      {page + 1}
      <button disabled={!more} onClick={() => go(page + 1)}>
        {t("اگلا", "Next")}
      </button>
    </div>
  );
}
export function Score({
  s,
  label,
}: {
  s: Detail["metrics"]["recent"];
  label: string;
}) {
  return (
    <section className="score">
      <strong>{label}</strong>
      <div className="row">
        <b dir="ltr">{s.percent === null ? "—" : s.percent + "%"}</b>
        <div>
          <bdi>{s.checked ? s.good + "/" + s.checked : "—"}</bdi>{" "}
          {t("دونوں جگہیں صاف ملیں", "checked days both clear")}
          <br />
          {s.unknown} {t("دن نامعلوم", "days unknown")}
        </div>
      </div>
      <div className="bar">
        {Array.from({ length: s.length }, (_, i) => (
          <i
            key={i}
            className={i < s.good ? "green" : i < s.checked ? "red" : ""}
          />
        ))}
      </div>
      <small>
        {t("قریبی گلی میں کچرا", "Nearby waste")} · {s.nearby} {t("دن", "days")}
      </small>
    </section>
  );
}
export async function shrink(file: File) {
  if (
    file.size > 14e6 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    throw Error("photo");
  const img = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1280 / Math.max(img.width, img.height)),
      c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const result = c.toDataURL("image/jpeg", 0.76).split(",")[1];
    if (!result || result.length > 1100000) throw Error("photo");
    return result;
  } finally {
    img.close();
  }
}
export type Proof = {
  image?: string;
  gps?: { lat: number; lon: number; accuracy: number };
};
export function Evidence({
  located,
  value,
  set,
}: {
  located: boolean;
  value: Proof;
  set: (p: Proof) => void;
}) {
  const [error, problem] = useState(""),
    [busy, spin] = useState(false);
  return (
    <div className="proof">
      <div className="row">
        <label className="attach">
          <Camera size={18} />
          {value.image
            ? t("تصویر بدلیں", "Change photo")
            : t("تصویر شامل کریں", "Add photo")}
          <input
            type="file"
            accept="image/jpeg,image/webp,image/png"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              spin(true);
              problem("");
              try {
                set({ ...value, image: await shrink(f) });
              } catch {
                problem("photo");
                set({ ...value, image: undefined });
              } finally {
                spin(false);
              }
            }}
          />
        </label>
        {located && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (value.gps) {
                set({ ...value, gps: undefined });
                return;
              }
              if (!navigator.geolocation) return problem("location");
              spin(true);
              problem("");
              navigator.geolocation.getCurrentPosition(
                (p) => {
                  set({
                    ...value,
                    gps: {
                      lat: p.coords.latitude,
                      lon: p.coords.longitude,
                      accuracy: p.coords.accuracy,
                    },
                  });
                  spin(false);
                },
                () => {
                  spin(false);
                  problem("location");
                },
                { timeout: 8500 },
              );
            }}
          >
            <LocateFixed size={17} />
            {value.gps
              ? t("مقام ہٹائیں", "Remove GPS")
              : t("مقام بتائیں", "Use GPS")}
          </button>
        )}
      </div>
      {busy && (
        <input
          aria-label="…"
          value=""
          required
          onChange={() => {}}
          placeholder="…"
        />
      )}
      {error && <p role="alert">{message(error)}</p>}
      {value.gps && (
        <small>
          <CheckCircle2 size={14} />{" "}
          {t(
            "صرف فاصلے کی درجہ بندی محفوظ ہو گی۔",
            "Only an approximate distance category is saved.",
          )}
        </small>
      )}
      {value.image && (
        <>
          <img
            className="preview"
            src={"data:image/jpeg;base64," + value.image}
            alt={t("تصویر", "Preview")}
          />
          <button
            type="button"
            onClick={() => set({ ...value, image: undefined })}
          >
            {t("ہٹائیں", "Remove")}
          </button>
          <label className="check">
            <input type="checkbox" required />
            {t(
              "تصویر میں چہرے، نمبر پلیٹ یا گھر کی شناخت نہیں ہے۔ معائنہ کار اسے ۳۰ دن تک دیکھ سکتا ہے۔",
              "No faces, plates or home details. I agree to auditor access for up to 30 days.",
            )}
          </label>
        </>
      )}
      <small>
        {t(
          "تصویر اور مقام اختیاری ہیں۔ خطرے کے قریب نہ جائیں۔",
          "Evidence is optional. Stay away from hazards.",
        )}
      </small>
    </div>
  );
}
