import { useState } from "react";
import { Phone, ShieldAlert } from "lucide-react";
import { routes, causes, states, type Actor } from "../src/model.ts";
import type { Detail } from "../src/views.ts";
import {
  t,
  title,
  Field,
  Select,
  Form,
  Evidence,
  type Send,
  type Proof,
  date,
} from "./shared.tsx";
type Props = { d: Detail; u: Actor; send: Send };
export function NewSite({ send }: { send: Send }) {
  return (
    <>
      <h2>{t("نئی جگہ", "Register a site")}</h2>
      <p>
        {t(
          "صرف عوامی جگہ لکھیں۔ گھر کا پتہ نہ دیں۔",
          "Choose a public landmark. Never enter a home address.",
        )}
      </p>
      <Form
        label={t("محفوظ کریں", "Save site")}
        submit={async ({ lat, lon, ...rest }) => {
          if (!!lat !== !!lon) throw Error("invalid");
          await send({
            action: "site",
            ...rest,
            point: lat ? { lat: Number(lat), lon: Number(lon) } : undefined,
          });
        }}
      >
        <Field name="name" label={t("مرکزی جگہ", "Main landmark")} />
        <Field name="nearby" label={t("قریبی گلی", "Nearby street")} />
        <Field name="area" label={t("علاقہ", "Area")} />
        <Field
          name="schedule"
          label={t("گاڑی کب آتی ہے؟", "Expected pickup window")}
        />
        <details>
          <summary>
            {t("اختیاری نقشے کا مقام", "Optional landmark coordinates")}
          </summary>
          <Field
            name="lat"
            label={t("عرض بلد", "Latitude")}
            optional
            pattern="-?[0-9]+([.][0-9]+)?"
          />
          <Field
            name="lon"
            label={t("طول بلد", "Longitude")}
            optional
            pattern="-?[0-9]+([.][0-9]+)?"
          />
        </details>
      </Form>
    </>
  );
}
function Pick({ label, name }: { label: string; name: string }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="choices">
        {states.map((s) => (
          <label key={s} className={s}>
            <input required type="radio" name={name} value={s} />
            {title(s)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
export function Observe({ d, u, send }: Props) {
  const [proof, set] = useState<Proof>({});
  const audit = u.role === "auditor";
  const hazard = d.active?.hazard;
  if (
    audit &&
    hazard &&
    (!d.active?.service?.reference ||
      d.active.service.authority !== "specialist")
  )
    return (
      <p className="warn">
        {t(
          "ماہر ٹیم کے حوالے تک دور رہیں۔",
          "Stay away until a specialist referral has been recorded.",
        )}
      </p>
    );
  return (
    <>
      <h2>
        {audit
          ? t("دونوں جگہیں چیک کریں", "Inspect both locations")
          : t("ابھی کیا نظر آیا؟", "What do you see now?")}
      </h2>
      <Form
        label={
          audit
            ? t("معائنہ محفوظ کریں", "Save inspection")
            : t("اطلاع بھیجیں", "Send report")
        }
        submit={async (v) => {
          const data = audit
            ? {
                action: "audit",
                revision: d.active?.revision ?? null,
                specialistRef: v.specialistRef,
              }
            : {
                action: "observe",
                channel: v.channel ?? "app",
                hazard: !!v.hazard,
              };
          await send({
            ...data,
            main: v.main,
            near: v.near,
            ...proof,
            consent: proof.image ? true : undefined,
          });
        }}
      >
        {u.role === "coordinator" && (
          <Select
            name="channel"
            items={["phone", "inPerson"]}
            label={t("اطلاع کیسے ملی؟", "Assisted report via")}
          />
        )}
        <Pick name="main" label={d.site.name} />
        <Pick name="near" label={d.site.nearby} />
        {!audit ? (
          <label className="check">
            <input type="checkbox" name="hazard" />
            <ShieldAlert size={18} />
            {t(
              "خطرناک کچرے کا شک ہے۔ دور رہیں۔",
              "Possible hazardous waste. Keep away.",
            )}
          </label>
        ) : hazard ? (
          <Field
            name="specialistRef"
            label={t(
              "ماہر ٹیم کی کلیئرنس کا حوالہ",
              "Specialist clearance reference",
            )}
          />
        ) : null}
        <Evidence located={d.site.located} value={proof} set={set} />
      </Form>
      <p>
        {audit
          ? t(
              "دونوں جگہیں صاف ہوں تو کیس بند ہو گا۔",
              "The case closes only when both locations are clear.",
            )
          : t(
              "یہ اطلاع مقامی ٹیم کو ملے گی۔ سرکاری شکایت خود درج نہیں ہوتی۔",
              "The local team receives this report. It does not file a government complaint.",
            )}
      </p>
    </>
  );
}
export function Service({ d, u, send }: Props) {
  const [proof, set] = useState<Proof>({}),
    a = d.active;
  const k = { caseId: a?._id, revision: a?.revision };
  if (!a) return <p>{t("کوئی کھلا مسئلہ نہیں۔", "No active case.")}</p>;
  return (
    <>
      <h2>{t("اگلا قدم", "Next action")}</h2>
      {a.job && (
        <section className="note">
          <b>
            {a.job.vehicle} · {a.job.worker}
          </b>
          <p>
            {date(a.job.start)} – {date(a.job.end)}
          </p>
          <bdi>{a.job.code}</bdi>
        </section>
      )}
      {u.role === "worker" ? (
        a.job ? (
          <Form
            label={t("صورت حال بھیجیں", "Save update")}
            submit={async (v) =>
              send({
                action: "work",
                ...k,
                ...v,
                ...proof,
                consent: proof.image ? true : undefined,
              })
            }
          >
            <Select
              name="result"
              label={t("کیا ہوا؟", "What happened?")}
              items={["collected", "declined", "unsafe"]}
            />
            <Evidence value={proof} set={set} located={false} />
            <small>
              {t(
                "صرف اجازت کے ساتھ کام کریں۔ کچرا اٹھنا تلفی کا ثبوت نہیں۔",
                "Work only with authorization. Pickup does not prove disposal.",
              )}
            </small>
          </Form>
        ) : (
          <p>
            {t("آپ کا کوئی موجودہ کام نہیں۔", "No current assignment for you.")}
          </p>
        )
      ) : (
        <>
          <p>
            {t("متوقع وقت", "Expected pickup")} · {d.site.schedule}
          </p>
          {a.service?.lastContact && (
            <div className="note">
              {title(a.service.route!)} · {title(a.service.authority!)} ·{" "}
              {title(a.service.contactResult!)} <bdi>{a.service.reference}</bdi>
              <br />
              {date(a.service.lastContact)}
            </div>
          )}
          <a className="call" href="tel:1128">
            <Phone size={16} />
            {t("سالڈ ویسٹ بورڈ کو فون کریں", "Call SSWMB")} · 1128
          </a>
          <Form
            label={t("رابطہ محفوظ کریں", "Save contact")}
            submit={async (v) =>
              send({
                action: "refer",
                ...k,
                ...v,
                reference: v.reference || undefined,
              })
            }
          >
            <Select
              name="route"
              label={t("کیا گاڑی آئی؟", "Did the truck come?")}
              items={routes}
              initial={a.service?.route}
            />
            <Select
              name="authority"
              label={t("کس سے رابطہ کیا؟", "Who did you contact?")}
              items={
                a.hazard
                  ? ["specialist"]
                  : ["SSWMB", "KMC", "operator", "specialist"]
              }
              initial={a.hazard ? "specialist" : a.service?.authority}
            />
            <Select
              name="result"
              label={t("جواب", "Response")}
              items={["filed", "noAnswer", "followed", "claimedClear"]}
            />
            <Field
              name="reference"
              optional
              max={49}
              label={t(
                "حوالہ نمبر، جواب نہ ملنے پر چھوڑ دیں",
                "Reference, omit if no answer",
              )}
            />
          </Form>
          {!a.hazard &&
            a.service?.authority === "operator" &&
            a.service.reference &&
            (!a.job || a.job.end <= d.now) &&
            a.status !== "toCheck" && (
              <details>
                <summary>
                  {t("مجاز ٹیم کو کام دیں", "Assign authorized crew")}
                </summary>
                <Form
                  label={t("کام دیں", "Assign")}
                  submit={async (v) =>
                    send({
                      action: "assign",
                      ...k,
                      ...v,
                      starts: v.starts
                        ? Date.parse(v.starts + ":00+05:00")
                        : Date.now(),
                    })
                  }
                >
                  <Field
                    name="worker"
                    label={t("کارکن کا اکاؤنٹ", "Worker account")}
                  />
                  <Field name="vehicle" label={t("گاڑی", "Vehicle")} />
                  <Field
                    name="permit"
                    label={t("اجازت کا حوالہ", "Authorization reference")}
                  />
                  <Field
                    type="datetime-local"
                    optional
                    name="starts"
                    label={t(
                      "کراچی وقت، خالی ہو تو ابھی",
                      "Karachi start, blank for now",
                    )}
                  />
                </Form>
              </details>
            )}
        </>
      )}
    </>
  );
}
export function Plan({ d, u, send }: Props) {
  const p = d.trial,
    coord = u.role === "coordinator";
  return (
    <>
      <h2>{t("کچرا دوبارہ کیوں آیا؟", "Why did waste return?")}</h2>
      {p && (
        <div className="note">
          <strong>
            {title(p.stage)} · {title(p.cause)}
          </strong>
          <p>
            {title(p.route)} · {p.evidence}
          </p>
          <p>
            {t("دوسری ممکنہ وجہ", "Alternative")} · {p.alternative}
          </p>
          <p>
            {t("تجویز", "Proposed change")} · {p.change}
          </p>
          {p.reason && (
            <p>
              {t("جائزہ", "Review")} · {p.reason}
            </p>
          )}
          {p.done && (
            <p>
              {p.done} · PKR {p.expense}
            </p>
          )}
        </div>
      )}
      {coord &&
        (!p ||
          p.stage === "rejected" ||
          (p.started && d.now - p.started > 91 * 86400000)) && (
          <Form
            label={t("جائزے کے لیے بھیجیں", "Submit for review")}
            submit={async (v) => send({ action: "propose", ...v })}
          >
            <Select
              name="route"
              label={t(
                "پہلے گاڑی کا وقت دیکھیں",
                "Check collection timing first",
              )}
              items={routes}
            />
            <Select
              name="cause"
              label={t("ممکنہ وجہ", "Possible cause")}
              items={causes}
            />
            <Field
              name="evidence"
              long
              label={t("ثبوت، نام شامل نہ کریں", "Evidence without names")}
            />
            <Field
              name="alternative"
              long
              label={t("دوسری ممکنہ وجہ", "Another explanation")}
            />
            <Field
              name="change"
              long
              label={t("کون سی تبدیلی آزمائیں؟", "One change to try")}
            />
          </Form>
        )}
      {!coord && p?.stage === "proposed" && (
        <Form
          label={t("فیصلہ محفوظ کریں", "Record decision")}
          submit={async (v) =>
            send({
              action: "decide",
              trial: p._id,
              accept: v.accept === "approved",
              reason: v.reason,
            })
          }
        >
          <Select
            label={t("فیصلہ", "Decision")}
            name="accept"
            items={["approved", "rejected"]}
          />
          <Field name="reason" long label={t("وجہ", "Reason")} />
        </Form>
      )}
      {coord && p?.stage === "approved" && (
        <Form
          label={t("نفاذ کی تصدیق کریں", "Record implementation")}
          submit={async (v) =>
            send({
              action: "implement",
              trial: p._id,
              done: v.done,
              expense: Number(v.expense),
            })
          }
        >
          <Field
            long
            name="done"
            label={t("حقیقت میں کیا بدلا؟", "What actually changed?")}
          />
          <Field
            type="number"
            name="expense"
            label={t("اضافی خرچ، روپے", "Extra cost in PKR")}
          />
        </Form>
      )}
      {!p && !coord && <p>{t("کوئی تجویز نہیں۔", "No proposal yet.")}</p>}
    </>
  );
}
export function Reviews({ u, d, send }: Props) {
  const a =
    u.role === "worker"
      ? [d.active, d.previous].find((c) => c?.own)
      : (d.active ?? d.previous);
  return (
    <>
      <h2>{t("نجی درخواست", "Private review")}</h2>
      <p>
        {t(
          "صرف معائنہ کار اور آپ پیغام دیکھ سکتے ہیں۔ کام سے شناخت کا اندازہ ہو سکتا ہے۔ نام یا فون نمبر نہ لکھیں۔",
          "Only you and auditors see the message in the app. An assignment can reveal identity. Leave out names and phone numbers.",
        )}
      </p>
      {u.role !== "auditor" && a && (
        <Form
          label={t("نجی طور پر بھیجیں", "Send privately")}
          submit={async (v) => send({ action: "review", caseId: a._id, ...v })}
        >
          <Field
            long
            label={t("کیا مسئلہ ہے؟", "What happened?")}
            name="reason"
          />
        </Form>
      )}
      {!a && !d.tickets.length && (
        <p>{t("ابھی کوئی کیس نہیں۔", "No case yet.")}</p>
      )}
      {d.tickets.map((r) => (
        <section key={r._id} className="note">
          <small>
            {date(r.at)} · {r.caseId.slice(0, 8)}
          </small>
          <p>{r.reason}</p>
          {r.outcome ? (
            <b>{r.outcome}</b>
          ) : u.role === "auditor" ? (
            <Form
              label={t("جواب دیں", "Reply")}
              submit={async (v) =>
                send({ action: "resolve", ticket: r._id, ...v })
              }
            >
              <Field name="outcome" long label={t("جواب", "Response")} />
            </Form>
          ) : (
            t("جواب کا انتظار", "Awaiting review")
          )}
        </section>
      ))}
    </>
  );
}
