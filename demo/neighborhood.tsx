import React, { useState, useEffect, useRef } from "react";
import {
  causes,
  expenseNames,
  finances,
  routeOptions,
  type Budget,
} from "./outcomes.ts";
import { ClipboardList, Search } from "lucide-react";

const text = (label: string, name: string, hint?: string) => (
  <label>
    {label}
    <input
      name={name}
      required
      minLength={3}
      maxLength={180}
      placeholder={hint}
    />
  </label>
);
const fields = (e: React.FormEvent<HTMLFormElement>) =>
  Object.fromEntries(new FormData(e.currentTarget));
type Panel = {
  data: any;
  busy: boolean;
  run: (a: string, b: any) => Promise<void>;
  when: (t: number) => string;
};
const example: Budget = {
  homes: 500,
  paying: 100,
  fee: 300,
  backing: 0,
  wages: 26000,
  transport: 7000,
  receiving: 5000,
  review: 4000,
  other: 3000,
};
const rupees = (n: number) => "PKR " + n.toLocaleString("en-PK");
function Funding({ data, run, busy }: Panel) {
  const [b, set] = useState<Budget>(data.finance ?? example);
  const f = finances(b);
  const input = (key: keyof Budget, label: string) => (
    <label key={key}>
      {label}
      <input
        type="number"
        min={key === "homes" ? 1 : 0}
        step="1"
        required
        max={key === "paying" ? b.homes : key === "homes" ? 100000 : 10000000}
        value={Number.isNaN(b[key]) ? "" : b[key]}
        onChange={(e) => set({ ...b, [key]: e.target.valueAsNumber })}
      />
    </label>
  );
  const good =
    b.paying <= b.homes &&
    b.homes >= 1 &&
    Object.values(b).every((x) => Number.isSafeInteger(x) && x >= 0);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run("budget", { budget: b });
      }}
    >
      <p>
        Illustrative monthly figures in whole PKR. Change the assumptions to
        test low participation. No fees are charged.
      </p>
      <div className="formgrid">
        {input("homes", "Households in area")}
        {input("paying", "Paying households")}
        {input("fee", "Monthly contribution per home")}
        {input("backing", "Committed support")}
        {(Object.keys(expenseNames) as (keyof typeof expenseNames)[]).map((k) =>
          input(k, expenseNames[k]),
        )}
      </div>
      {good ? (
        <>
          <div className={f.balance < 0 ? "alert" : "good"} aria-live="polite">
            <small>MONTHLY ESTIMATE</small>
            <strong>
              {rupees(Math.abs(f.balance))}{" "}
              {f.balance < 0 ? "shortfall" : "remaining"}
            </strong>
            {rupees(f.income)} income · {rupees(f.cost)} costs
            <br />
            {f.minimum === null
              ? "Fee income cannot cover this gap"
              : f.minimum > b.homes
                ? "Even full participation falls short"
                : f.minimum + " paying households needed to break even"}
          </div>
          <div className="grid compare">
            {[20, 50, 100].map((n) => (
              <article key={n}>
                <small>{n}% participation</small>
                <strong>
                  {rupees(
                    finances({ ...b, paying: Math.floor((b.homes * n) / 100) })
                      .balance,
                  )}
                </strong>
                net per month
              </article>
            ))}
          </div>
        </>
      ) : (
        <p className="alert">Check the amounts and household counts.</p>
      )}
      {f.balance < 0 && (
        <p>Saving this shortfall withdraws any uncollected pickups.</p>
      )}
      <button disabled={busy || !good}>Save monthly scenario</button>
    </form>
  );
}

export function Neighborhood(props: Panel) {
  const { data, run, busy, when } = props;
  const m = data.metrics,
    C = data.role === "Coordinator",
    paused = data.service.mode === "Monitoring only",
    sample = data.sample;
  const submit = (a: string) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const b: any = fields(e);
    if (a === "participation")
      for (const k of ["invited", "enrolled", "seen", "onTime"])
        b[k] = Number(b[k]);
    if (a === "service")
      b.mode = paused ? "Partner available" : "Monitoring only";
    run(a, b);
  };
  const options = routeOptions(data.cases, !!data.pause);
  const alerts = m["Returns observed"] + m["Nearby waste sightings"];
  const keys = [
    "Both clear / paired visits",
    "Returns observed",
    "Nearby waste sightings",
    "Unknown checks",
  ];
  const tiles = (names: string[]) => (
    <div className="metrics">
      {names.map((k) => (
        <div key={k}>
          {k}
          <strong>{m[k]}</strong>
        </div>
      ))}
    </div>
  );
  const duty = data.cases.filter((v: any) => v.recheck && !v.recheck.closed);
  return (
    <section className="overview">
      <div className="row spread">
        <small>QALANDARIA PARK &amp; ADJACENT STREET</small>
        <b className="tag">
          {data.pause ? "Monitoring only" : data.service.mode}
        </b>
      </div>
      <h2>
        {alerts
          ? "Waste observed during follow-up"
          : !data.cases.length
            ? "No reports yet"
            : m["Unknown checks"] || m["Nearby unknown"]
              ? "Evidence incomplete"
              : "Neighborhood checks"}
      </h2>
      <p>
        All recorded visits, including extra inspections. A clear snapshot
        cannot establish continuous cleanliness.
      </p>
      {tiles(keys)}
      {m["Uninspected reports"] > 0 && (
        <p>Awaiting field observation · {m["Uninspected reports"]} reports</p>
      )}
      {C &&
        options.map((x) => (
          <div className="hint" key={x.material}>
            <b>
              Possible shared route · {x.gate} and {x.street}
            </b>
            <br />
            Both points have {x.material.toLowerCase()} waste. Confirm capacity
            and timing first. To combine stops, assign the same crew and
            destination, weigh each stop and submit one load ticket.
          </div>
        ))}
      {duty.length > 0 && (
        <p className="alert">
          Independent second check due · {duty.map((x: any) => x.id).join(", ")}
        </p>
      )}
      {data.pause && !paused && (
        <p className="alert">
          {data.pause} · Collection is paused.{" "}
          {data.pause === "Funding required" &&
            "Save a monthly scenario that covers costs. An unfunded scenario withdraws outstanding pickups."}
        </p>
      )}
      {paused && (
        <p className="alert">
          Monitoring only · {data.service.reason}. Reporting and observation
          remain available. All uncollected assignments have been withdrawn.
        </p>
      )}
      <details>
        <summary>Collection, participation and visit details</summary>
        {tiles(Object.keys(m).filter((k) => !keys.includes(k)))}
        <p>
          Clean / observed counts the inspected point alone. Paired visits
          require known conditions at both places. Unknown checks are due visits
          without a record. Returns count sightings, which may include the same
          pile.
        </p>
      </details>
      {C && (
        <details>
          <summary>Collection availability &amp; escalation</summary>
          <p>
            Current reason · {data.service.reason}{" "}
            {data.service.reference && " · " + data.service.reference}
          </p>
          <p>
            {paused
              ? "Restoring the fictional partner requires fresh assignments."
              : "Pause if funding, a permitted collector or an accepting destination falls through. This cancels all outstanding pickups immediately."}
          </p>
          <form key={String(paused)} onSubmit={submit("service")}>
            {text("Reason for change", "reason")}
            <label>
              Example complaint reference (optional)
              <input name="reference" maxLength={50} />
            </label>
            <button disabled={busy}>
              {paused ? "Restore demo partner" : "Switch to monitoring only"}
            </button>
          </form>
        </details>
      )}
      {C && (
        <details>
          <summary>
            Monthly cost &amp; funding ·{" "}
            {data.finance
              ? rupees(finances(data.finance).balance) + " net"
              : "No saved scenario"}
          </summary>
          <Funding {...props} />
        </details>
      )}
      {C && (
        <details>
          <summary>Voluntary household participation</summary>
          <p>
            One aggregate sample per observation round. Use fictional counts
            only. People outside the sample remain unknown.
          </p>
          {sample && (
            <p>
              Last sample · {when(sample.at)} · {sample.reason}
            </p>
          )}
          <form onSubmit={submit("participation")}>
            <div className="formgrid">
              {Object.entries({
                invited: "Homes invited",
                enrolled: "Opted in",
                seen: "Handovers observed",
                onTime: "On time",
              }).map(([k, label]) => (
                <label key={k}>
                  {label}
                  <input
                    type="number"
                    name={k}
                    min={k === "invited" ? 1 : 0}
                    max="100000"
                    required
                    defaultValue={sample?.[k]}
                  />
                </label>
              ))}
            </div>
            {text(
              "Observation window and method",
              "reason",
              "Morning route, independent count",
            )}
            <button disabled={busy}>Save participation sample</button>
          </form>
        </details>
      )}
    </section>
  );
}

export function Prevention({ data, busy, run, when, c }: Panel & { c: any }) {
  const C = data.role === "Coordinator";
  const [cause, setCause] = useState<keyof typeof causes>("Unknown");
  const f = c.trials?.at(-1);
  const paused = data.service.mode === "Monitoring only";
  const funded =
    data.finance &&
    finances(data.finance).balance >= 0 &&
    finances(data.finance).cost > 0;
  const serviceAvailable =
    !data.pause && !paused && funded && !!c.checks.length;
  function submit(a: string) {
    return (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const b: any = fields(e);
      if (a === "investigate") b.delay = Number(b.delay);
      run(a, { id: c.id, ...b });
    };
  }
  const mayStart =
    !f || f.decision === "More evidence" || f.started || data.now >= f.due;
  const context = c.parent || c.needsInspection || c.checks.length;
  const t = c.trial;
  return (
    <>
      {c.recheck && (
        <section className="card">
          <h3>Independent second check</h3>
          <p>
            {c.recheck.reason} · First reviewer {c.recheck.first}
          </p>
          {c.recheck.reason === "Shared load" && (
            <p>One decision applies to every stop on this receipt.</p>
          )}
          {c.recheck.history.map((v: any, i: number) => (
            <p key={i}>
              {when(v.at)} · {v.by} · {v.result} · {v.reason}
            </p>
          ))}
          {!c.recheck.closed &&
            (C || data.name === c.recheck.first ? (
              <p className="alert">
                A different auditor must review this record.
              </p>
            ) : (
              <form onSubmit={submit("spotcheck")}>
                <label>
                  Cross-check result
                  <select name="result" required defaultValue="">
                    <option disabled value="">
                      Choose after reviewing
                    </option>
                    <option>Corroborated</option>
                    <option>Inconclusive</option>
                    <option>Discrepancy</option>
                  </select>
                </label>
                {text("Independent evidence", "reason")}
                <button disabled={busy}>Save second check</button>
              </form>
            ))}
        </section>
      )}
      {!c.hazard && !!context && (
        <section className="card prevention">
          <div className="row spread">
            <small>PREVENTION · {c.id}</small>
            <Search size={19} />
          </div>
          <h2>
            {!f
              ? "Investigate the cause"
              : !f.decision
                ? "Evidence review"
                : f.started
                  ? "Check the intervention"
                  : f.decision === "Supported"
                    ? "Record what changed"
                    : "Revisit the evidence"}
          </h2>
          {f && (
            <>
              <p>
                <b>{f.cause}</b> · {f.owner} · {f.decision || "Proposed"}
              </p>
              <p>{f.finding}</p>
              <p>Alternative · {f.alternative}</p>
              <p>Proposed change · {f.action}</p>
              {!f.started && (
                <p className={f.due <= data.now ? "alert" : ""}>
                  Action due {when(f.due)}
                </p>
              )}
              {f.reviewedBy && (
                <p>
                  Reviewed by {f.reviewedBy} · {f.reviewNote}
                </p>
              )}
              {f.started && (
                <>
                  <p>
                    {f.kind} · {when(f.started)} · {f.implementation}
                  </p>
                  <div
                    className={
                      t.out || t.gap || t.openReport ? "alert" : "good"
                    }
                  >
                    <strong>{t.status}</strong>
                    {t.checked ? t.days + "/" + t.checked : "No"} checked days
                    clear · {t.unknown} days unknown · {t.visits} visits since
                    the change
                  </div>
                  {t.span > 0 && (
                    <div className="hint">
                      <b>Both locations clear · paired visits</b>
                      <p>
                        Before the change · {t.before.rate}
                        <br />
                        After the change · {t.after.rate}
                      </p>
                      Matched windows of {t.span / 3600000} hours on each side
                      of the change, up to one week.{" "}
                      {t.before.missing + t.after.missing} incomplete
                      observations excluded. Different visit times may affect
                      the comparison.
                    </div>
                  )}
                  <p>
                    Each checked day counts once. Any waste seen at either point
                    remains visible for this trial. Unobserved days cannot
                    establish sustained improvement.
                  </p>
                  {t.dates.map((x: any) => (
                    <p key={x.slot}>
                      Follow-up {x.slot} · {when(x.at)} ·{" "}
                      {x.record
                        ? x.record.result + " / " + x.record.adjacent
                        : x.missing
                          ? "Unknown"
                          : "Pending"}
                    </p>
                  ))}
                </>
              )}
              {!C && !f.decision && (
                <form onSubmit={submit("validate")}>
                  <label>
                    Evidence decision
                    <select name="decision" required defaultValue="">
                      <option disabled value="">
                        Select a finding
                      </option>
                      <option>More evidence</option>
                      {f.cause !== "Unknown" && <option>Supported</option>}
                    </select>
                  </label>
                  {text("Independent review notes", "reason")}
                  <button disabled={busy}>Review finding</button>
                </form>
              )}
              {C && f.decision === "Supported" && !f.started && (
                <form onSubmit={submit("implement")}>
                  {!serviceAvailable && (
                    <p className="alert">
                      Service changes require a field visit, an available
                      partner and a saved monthly scenario covering nonzero
                      costs. You can still monitor.
                    </p>
                  )}
                  <label>
                    Change type
                    <select name="kind" required defaultValue="">
                      <option value="" disabled>
                        Choose what happened
                      </option>
                      <option>Observation only</option>
                      {serviceAvailable && <option>Service change</option>}
                    </select>
                  </label>
                  {text(
                    "What was actually done?",
                    "reason",
                    "Record the change and supporting evidence",
                  )}
                  <button disabled={busy}>Record implementation</button>
                </form>
              )}
              {c.trials.length > 1 && (
                <details>
                  <summary>Earlier investigations</summary>
                  {c.trials.slice(0, -1).map((v: any, i: number) => (
                    <p key={i}>
                      {when(v.at)} · {v.cause} · {v.finding} · {v.action} ·{" "}
                      {v.decision || "Unreviewed"} · {v.implementation}
                    </p>
                  ))}
                </details>
              )}
            </>
          )}
          {C && mayStart && (
            <details
              open={!f || f.decision === "More evidence"}
              key={c.trials?.length || 0}
            >
              <summary>
                {f ? "Start another investigation" : "Record field findings"}
              </summary>
              <form onSubmit={submit("investigate")}>
                <label>
                  Possible cause
                  <select
                    name="cause"
                    value={cause}
                    onChange={(e) =>
                      setCause(e.target.value as keyof typeof causes)
                    }
                  >
                    {Object.keys(causes).map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <p className="hint">Suggested next step · {causes[cause]}</p>
                {text(
                  "Observed evidence",
                  "reason",
                  "Compare service logs and field notes",
                )}
                {text("Alternative explanation", "alternative")}
                {text("Proposed action", "action")}
                <label>
                  Action due in hours
                  <input
                    type="number"
                    min="1"
                    max="720"
                    defaultValue="24"
                    required
                    name="delay"
                  />
                </label>
                <button disabled={busy}>Send for independent review</button>
              </form>
            </details>
          )}
          {!f && !C && (
            <p>
              The coordinator can propose an explanation after a field visit.
              Compare it with the evidence before approval.
            </p>
          )}
        </section>
      )}
    </>
  );
}

export function Inspections({ c, data, run, busy, when }: Panel & { c: any }) {
  const [preferTrial, setTrial] = useState(false);
  const trial = preferTrial && !!c.trial;
  const dates = trial ? c.trial.dates : c.environment.dates;
  const slots = dates.filter((x: any) => x.open).map((x: any) => x.slot);
  if (trial || c.baseline) slots.push("Extra");
  if (!trial) {
    if (
      c.plan &&
      !c.checks.some((v: any) => v.slot === "Review") &&
      c.plan.due <= data.now
    )
      slots.push("Review");
    if (!c.baseline) slots.push("Survey");
  }
  return (
    <div>
      <h3>
        <ClipboardList size={17} /> Field visit
      </h3>
      {c.trial && (
        <label>
          Inspection schedule
          <select
            value={trial ? "Intervention" : "Baseline"}
            onChange={(e) => setTrial(e.target.value === "Intervention")}
          >
            <option>Baseline</option>
            <option>Intervention</option>
          </select>
        </label>
      )}
      {dates.map((x: any) => (
        <p key={x.slot}>
          {x.slot} · {when(x.at)} ·{" "}
          {x.record?.result ||
            (x.missing ? (x.open ? "Due now" : "Missed · Unknown") : "Pending")}
        </p>
      ))}
      <form
        key={String(trial) + ":" + data.now + ":" + c.checks.length}
        onSubmit={(e) => {
          e.preventDefault();
          run("inspect", {
            id: c.id,
            ...fields(e),
            cycle: trial ? "Intervention" : "Baseline",
          });
        }}
      >
        <label>
          Visit
          <select name="slot">
            {slots.map((x: string) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Site
          <select name="result" defaultValue="" required>
            <option disabled value="">
              Choose a condition
            </option>
            <option>Clean</option>
            <option>Waste returned</option>
          </select>
        </label>
        <label>
          {c.place === "Adjacent street" ? "Park entrance" : "Adjacent street"}
          <select name="adjacent">
            <option>Unknown</option>
            <option>Clean</option>
            <option>Waste returned</option>
          </select>
        </label>
        <button disabled={busy}>Save inspection</button>
      </form>
    </div>
  );
}

// Only request local dictation when the browser explicitly supports a
// downloaded Urdu model. Never fall back to a remote speech provider.
export function ObservationNote() {
  const [note, set] = useState("Bags beside the gate");
  const [status, tell] = useState("");
  const speech = useRef<any>(null);
  const [recording, active] = useState(false);
  useEffect(() => () => speech.current?.abort(), []);
  async function dictate() {
    if (speech.current) {
      speech.current.stop();
      return;
    }
    const SR =
      (window as any).SpeechRecognition ??
      (window as any).webkitSpeechRecognition;
    const fallback =
      "Offline Urdu dictation is unavailable. Type in Urdu or Roman Urdu, or choose a phrase.";
    try {
      if (
        !SR?.available ||
        !("processLocally" in SR.prototype) ||
        (await SR.available({ langs: ["ur-PK"], processLocally: true })) !==
          "available"
      ) {
        tell(fallback);
        return;
      }
      const recognition = new SR();
      recognition.lang = "ur-PK";
      recognition.processLocally = true;
      recognition.onresult = (event: any) => {
        set(event.results[0][0].transcript.slice(0, 180));
        tell("Review the transcript before submitting.");
      };
      recognition.onerror = () => tell(fallback);
      recognition.onend = () => {
        active(false);
        speech.current = null;
      };
      recognition.start();
      speech.current = recognition;
      active(true);
      tell("Listening on this device. Use fictional observations only.");
    } catch {
      tell(fallback);
    }
  }
  return (
    <>
      <label>
        Short observation
        <input
          dir="auto"
          name="note"
          value={note}
          onChange={(e) => set(e.target.value)}
          required
          minLength={3}
          maxLength={180}
        />
      </label>
      <details className="phrases">
        <summary>اردو · Roman Urdu or voice</summary>
        <div className="row">
          {[
            "Kachra wapas aa gaya",
            "Gari nahi aayi",
            "کوڑا دان بھر گیا ہے",
          ].map((v) => (
            <button
              type="button"
              className="outline"
              key={v}
              onClick={() => set(v)}
            >
              {v}
            </button>
          ))}
          <button type="button" onClick={dictate}>
            {recording ? "Stop listening" : "Dictate in Urdu"}
          </button>
        </div>
        <p role="status">
          {status || "Optional on-device recognition. No audio is saved."}
        </p>
      </details>
    </>
  );
}
