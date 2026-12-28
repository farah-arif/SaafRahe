import {
  Neighborhood,
  Prevention,
  ObservationNote,
  Inspections,
} from "./neighborhood.tsx";
import { CheckState } from "./check-state.ts";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Truck, ClipboardCheck, Trees, Clock, ShieldCheck } from "lucide-react";
let csrf = "";
const when = (n: number) =>
  new Date(n).toLocaleString("en-GB", {
    timeZone: "Asia/Karachi",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }) + " PKT";
const places = ["Qalandaria Park entrance", "Adjacent street"];
const warning =
  "Unable to verify. Keep your door closed. Do not hand over waste or money. Contact the coordinator through the app.";
async function api(path: string, body?: any, key?: string) {
  const r = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF": csrf,
      "Idempotency-Key": key || crypto.randomUUID(),
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.message);
  if (d.csrf) csrf = d.csrf;
  return d;
}
function field(
  label: string,
  name: string,
  options?: string[],
  value?: string,
  type = "text",
) {
  return (
    <label>
      {label}
      {options ? (
        <select name={name} defaultValue={value}>
          {options.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      ) : (
        <input
          name={name}
          type={type}
          defaultValue={value}
          required
          maxLength={180}
          step={type === "number" ? "any" : undefined}
        />
      )}
    </label>
  );
}
function Pickup() {
  const [gate] = useState(() => new CheckState());
  const [result, set] = useState<any>(),
    [busy, wait] = useState(false);
  useEffect(() => {
    const off = () => {
      gate.invalidate();
      set(false);
    };
    window.addEventListener("offline", off);
    window.addEventListener("pagehide", off);
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("pagehide", off);
    };
  }, []);
  useEffect(() => {
    if (result) {
      const t = setTimeout(() => set(false), 30000);
      return () => clearTimeout(t);
    }
  }, [result]);
  return (
    <section className="card narrow">
      <ShieldCheck />
      <h1>Check a pickup</h1>
      <p>Darwaza band rakhein. Pehle pickup verify karein.</p>
      <p>
        Use the current reference from the crew. A badge, photo or code alone
        cannot establish identity. No entry, OTP or payment.
      </p>
      <form
        onChange={() => {
          gate.invalidate();
          set(null);
        }}
        onSubmit={async (e) => {
          e.preventDefault();
          set(null);
          wait(true);
          try {
            const body = Object.fromEntries(new FormData(e.currentTarget));
            set(await gate.verify(() => api("check", body)));
          } catch {
            set(false);
          } finally {
            wait(false);
          }
        }}
      >
        {field("Public landmark", "place", places)}
        {field("Pickup reference", "code")}
        <button disabled={busy}>Check reference</button>
      </form>
      <div role="status">
        {result === false ? (
          <p className="alert">{warning}</p>
        ) : result ? (
          <div className="good">
            <strong>Current assignment · Compare all details</strong>
            <p>
              {result.alias} · {result.vehicle} · {result.place}
              <br />
              {when(result.from)} – {when(result.until)}
              <br />
              Reference expires {when(result.expires)}
            </p>
            If anything differs, {warning}
          </div>
        ) : null}
      </div>
      <p>
        Need help? Ask the coordinator for an assisted check or a private phone
        or in-person review.
      </p>
      <a href="/app">Open demo workspace →</a>
    </section>
  );
}
function App() {
  const [data, set] = useState<any>(),
    [selected, choose] = useState(""),
    [msg, tell] = useState(""),
    [busy, wait] = useState(false),
    [retry, again] = useState<any>(),
    [place, pick] = useState(places[0]),
    [filter, filterBy] = useState<any>({});
  async function load() {
    const session = await api("session");
    const link = document.querySelector("nav a.outline");
    if (link && session.signed) link.textContent = "Workspace →";
    set(session.signed ? await api("view") : false);
  }
  useEffect(() => {
    load().catch(() => tell("Connection failed. Refresh to retry."));
  }, []);
  async function run(a: string, b: any, key = crypto.randomUUID()) {
    wait(true);
    tell("");
    again(null);
    try {
      const d = await api(
        ["login", "logout"].includes(a) ? a : "do/" + a,
        b,
        key,
      );
      if (d.id) choose(d.id);
      if (a === "logout") {
        location.replace("/app");
        return;
      }
      await load();
      tell(d.message || "");
    } catch (e: any) {
      tell(e.message);
      if (a !== "login" && e instanceof TypeError)
        again(() => () => run(a, b, key));
    } finally {
      wait(false);
    }
  }
  function form(
    a: string,
    label: string,
    children?: React.ReactNode,
    extra: any = {},
  ) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const b: any = {
            ...extra,
            ...Object.fromEntries(new FormData(e.currentTarget)),
          };
          for (const k of ["kg", "bags", "delay"])
            if (k in b) b[k] = Number(b[k]);
          if (b.separated)
            b.separated =
              b.separated === "Unknown" ? null : b.separated === "Yes";
          if (a === "ticket")
            b.stops = new FormData(e.currentTarget).getAll("stops");
          if (a === "report") {
            b.at = data.now - Number(b.ago) * 3600000;
            delete b.ago;
          }
          run(a, b);
        }}
      >
        {children}
        <button disabled={busy}>{busy ? "Working…" : label}</button>
      </form>
    );
  }
  const feedback = (
    <div role="status" className={msg ? "toast" : ""}>
      {msg} {retry && <button onClick={retry}>Retry</button>}
      {msg && (
        <button
          aria-label="Dismiss"
          onClick={() => {
            tell("");
            again(null);
          }}
        >
          ×
        </button>
      )}
    </div>
  );
  if (data === undefined && msg && location.pathname === "/check")
    return (
      <p className="alert">
        {warning} <a href="/check">Retry</a>
      </p>
    );
  if (data === undefined)
    return (
      <>
        {feedback}
        <p>Loading…</p>
        <a href="">Refresh</a>
      </>
    );
  if (location.pathname === "/check") return <Pickup />;
  if (!data)
    return (
      <section className="card narrow">
        <small>FICTIONAL ACCOUNTS</small>
        <h1>
          {location.pathname === "/report" ? "Report garbage" : "Demo sign in"}
        </h1>
        <p>
          Use Sana for a resident report. Open a separate browser profile for
          each session.
        </p>
        {feedback}
        {form(
          "login",
          "Sign in",
          <>
            {field("Demo account", "name", [
              "sana",
              "omar",
              "ali",
              "noor",
              "bilal",
              "hina",
              "sadia",
              "zara",
            ])}
            {field(
              "Demo password",
              "password",
              undefined,
              "ParkDemo26!",
              "password",
            )}
          </>,
        )}
        <p>
          Sana & Zara · Residents
          <br />
          Omar · Coordinator
          <br />
          Ali & Noor · Workers
          <br />
          Bilal · Unapproved applicant
          <br />
          Hina & Sadia · Independent auditors
        </p>
      </section>
    );
  const { name, role, cases, events, now } = data;
  const R = role === "Resident",
    C = role === "Coordinator",
    W = role === "Worker",
    A = role === "Auditor";
  const c = cases.find((x: any) => x.id === selected) || cases[0],
    id = c?.id,
    j = c?.job;
  const suggested = data.suggestions.find((x: any) => x.place === place);
  const reason = (v: string) =>
    field("Reason or next step", "reason", undefined, v);
  const action = (a: string, l: string, kids?: React.ReactNode, extra = {}) =>
    form(a, l, kids, { id, ...extra });
  const log = (list: any[]) =>
    list.length ? (
      <ol>
        {list.map((e, i) => (
          <li key={i}>
            <small>
              {when(e.at)} · {e.id} {e.role}
            </small>
            <h3>
              {e.action} · {e.after}
            </h3>
            {e.detail} {e.evidence && <p>{e.evidence}</p>}
            {e.event && (
              <details>
                <summary>Event details</summary>
                {e.actor} · {e.event}
                <p>From {e.before}</p>
              </details>
            )}
          </li>
        ))}
      </ol>
    ) : (
      <p>No matching events yet.</p>
    );
  return (
    <>
      <div className="row spread">
        <div>
          <small>
            {role.toUpperCase()} / {name.toUpperCase()}
          </small>
          <h1>Park casebook</h1>
          <Clock size={15} /> {when(now)} · Demo time
        </div>
        <div className="row">
          <button
            className="outline"
            onClick={() => load().catch(() => tell("Refresh failed"))}
          >
            Refresh
          </button>
          {form("logout", "Sign out")}
        </div>
      </div>
      {feedback}
      {role === "Applicant" && (
        <p className="alert">Not approved. No access to jobs or collection.</p>
      )}
      {W &&
        data.outcomes.map((x: string, i: number) => (
          <p key={i} className="good">
            Review outcome · {x}
          </p>
        ))}
      {data.metrics && <Neighborhood {...{ data, busy, run, when }} />}
      {!data.metrics && data.pause && (
        <p className="alert">
          Monitoring only · No pickup is available. Reports and inspections can
          continue.
        </p>
      )}
      {(C || R) && (
        <details className="card" open={!c}>
          <summary>{R ? "Report garbage" : "Log assisted report"}</summary>
          <p>
            Fictional details only. Sample pile evidence attached. No names,
            home addresses or real photos.
          </p>
          {form(
            "report",
            suggested ? "Add observation" : "Save report",
            <>
              <label>
                Public landmark
                <select
                  name="place"
                  value={place}
                  onChange={(e) => pick(e.target.value)}
                >
                  {places.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              {suggested && (
                <p>
                  Same time and place? We’ll link a matching observation to{" "}
                  {suggested.id}.
                </p>
              )}
              {C && field("Source", "source", ["Phone", "In person"])}
              {field("Hours ago", "ago", ["0", "1", "2", "6", "12", "24"])}
              {field("Waste type", "material", [
                "Mixed",
                "Recyclable",
                "Organic",
                "Sharps",
                "Medical",
                "Chemical",
                "Unknown",
              ])}
              {field("Approximate bags", "bags", undefined, "4", "number")}
              <ObservationNote />
            </>,
            R ? { source: "App" } : {},
          )}
          <p>
            Suspected hazardous material? Keep your distance. Do not handle it.
          </p>
        </details>
      )}
      {C && (
        <details className="card">
          <summary>Assisted pickup check</summary>
          <Pickup />
        </details>
      )}
      {!c ? (
        <p>No active cases for this account.</p>
      ) : (
        <>
          <div className="tabs">
            {cases.map((v: any) => (
              <button
                className={id === v.id ? "" : "outline"}
                key={v.id}
                onClick={() => choose(v.id)}
              >
                {v.id} · {v.pickup}
              </button>
            ))}
          </div>
          <div key={id}>
            <h2>{c.place}</h2>
            <p>
              {id} · {c.material}{" "}
              {c.parent && " · Return linked to " + c.parent}
              {c.child && " · New incident " + c.child}
            </p>
            <div className="grid statuses">
              {[
                [Truck, "Pickup", c.pickup],
                [
                  ClipboardCheck,
                  "Disposal",
                  c.pickup === "No pickup needed"
                    ? "No delivery recorded"
                    : c.disposal,
                ],
                [Trees, "Last site check", c.site],
              ].map(([Icon, k, v]: any) => (
                <article key={k}>
                  <Icon /> {k}
                  <strong>{v}</strong>
                </article>
              ))}
            </div>
            {c.environment && (
              <div
                className={
                  c.environment.status === "Unresolved" ? "alert" : "hint"
                }
              >
                <b>Case history · {c.environment.status}</b>
                {c.environment.returned && " · Waste recorded at this point"}
                {c.environment.nearby && " · Waste recorded nearby"}
                {c.environment.missing > 0 &&
                  " · " + c.environment.missing + " missed or due"}
                {c.recheck?.flagged && " · Disposal disputed"}
              </div>
            )}
            {c.hazard && (
              <p className="alert">
                Specialist review required. Keep your distance. Do not handle
                it.
              </p>
            )}
            {c.needsInspection && (
              <p className="alert">
                Inspection required before classifying a return.
              </p>
            )}
            {!c.hypothesis && c.needsInspection && (
              <p>
                Cause unknown · Ask a coordinator to arrange a safe inspection.
              </p>
            )}
            {c.hypothesis && !c.trials?.at(-1)?.decision && (
              <p className="hint">Rule-based suggestion · {c.hypothesis}</p>
            )}
            {c.plan && (
              <p>
                {c.checks?.some((v: any) => v.slot === "Review")
                  ? "Inspection recorded · due"
                  : "Next inspection"}{" "}
                {when(c.plan.due)} · {c.plan.owner} {c.plan.action}
              </p>
            )}
            <div className="columns">
              <div>
                {(C || A) && <Prevention {...{ c, data, busy, run, when }} />}
                <div className="card">
                  <h2>Next steps</h2>
                  {j && (
                    <p>
                      Pickup window
                      <br />
                      {when(j.from)} – {when(j.until)}
                      <br />
                      {j.alias} {j.vehicle} {j.facility}
                    </p>
                  )}
                  {j && c.pickup !== "Collected" && (W || C) && (
                    <div className="good">
                      Pickup reference{" "}
                      <strong data-testid="code">
                        {now >= j.from && now < j.expires
                          ? j.code
                          : "Outside check window"}
                      </strong>
                      Expires {when(j.expires)}
                    </div>
                  )}
                  {R && (
                    <>
                      <p>
                        {j
                          ? "Compare the assignment before handing anything over."
                          : "Await coordinator review. No action needed."}
                      </p>
                      <a href="/check">Check a pickup →</a>
                    </>
                  )}
                  {C &&
                    j &&
                    !c.collected &&
                    now >= j.expires &&
                    now < j.until &&
                    action("renew", "Renew pickup reference", reason(""))}
                  {W && j && !c.collected && now >= j.expires && (
                    <p className="alert">
                      Reference expired. Ask the coordinator to renew or
                      reschedule before proceeding.
                    </p>
                  )}
                  {C &&
                    !data.pause &&
                    !c.needsInspection &&
                    !c.clearedWithoutPickup &&
                    !c.collected &&
                    !c.hazard && (
                      <>
                        {action(
                          "assign",
                          j ? "Reassign pickup" : "Assign pickup",
                          <>
                            {field("Organization", "partner", [
                              "None",
                              "Green Route",
                            ])}
                            {field("Worker", "worker", [
                              "ali",
                              "noor",
                              "bilal",
                            ])}
                            {field("Destination", "facility", [
                              "None",
                              "Harbor Recovery",
                              "Declined",
                            ])}
                            {field("Start in hours · 2 hour window", "delay", [
                              "0",
                              "1",
                              "24",
                              "48",
                            ])}
                            {reason("Agreed with neighborhood by phone")}
                          </>,
                        )}
                        {j &&
                          action(
                            "cancel",
                            "Close assignment",
                            <>
                              {field("Reason category", "kind", [
                                "Safety cancellation",
                                "Missed",
                              ])}
                              {reason("Route unsafe")}
                            </>,
                          )}
                      </>
                    )}
                  {C &&
                    c.parent &&
                    !c.plan &&
                    action(
                      "plan",
                      "Assign to me",
                      <>
                        {reason("Review missed pickup schedule")}
                        {field("Inspect in hours", "delay", ["24", "48"])}
                      </>,
                    )}
                  {W && !c.collected && (
                    <>
                      {now >= j.from &&
                        now < j.expires &&
                        (j.arrived
                          ? action(
                              "collect",
                              "Record collection",
                              <>
                                <p>Attach sample before and after evidence</p>
                                {field(
                                  "Weight kg",
                                  "kg",
                                  undefined,
                                  "40",
                                  "number",
                                )}
                                {field("Weight source", "source", [
                                  "Measured",
                                  "Estimated",
                                ])}
                                {field("Separated handover", "separated", [
                                  "Unknown",
                                  "Yes",
                                  "No",
                                ])}
                              </>,
                            )
                          : action("arrive", "Record arrival"))}
                      {action(
                        "support",
                        "Skip unsafe work & request support",
                        reason("Unsafe material at site"),
                      )}
                    </>
                  )}
                  {W && c.collected && c.disposal !== "Awaiting audit" && (
                    <>
                      <details>
                        <summary>Simulation receipt guide</summary>
                        <p>
                          10 June · K-17, 40 kg · HR100 used, HR300 mismatch,
                          HR200 valid. Two 40 kg stops on K-17 · HR500. K-22 ·
                          HR600. The demo register also includes later trips.
                        </p>
                      </details>
                      {action(
                        "ticket",
                        "Submit ticket",
                        <>
                          {field("Ticket number", "number", undefined, "")}
                          {field(
                            "Total load kg",
                            "kg",
                            undefined,
                            String(c.collected.kg),
                            "number",
                          )}
                          <p>
                            Selected stop · {id} · {c.collected.kg} kg. Use
                            measured weights when combining stops.
                          </p>
                          {cases
                            .filter(
                              (x: any) =>
                                x.id !== id &&
                                x.material === c.material &&
                                x.collected?.source === "Measured" &&
                                c.collected.source === "Measured" &&
                                x.job.vehicle === j.vehicle &&
                                x.job.facility === j.facility &&
                                ["Pending", "Review"].includes(x.disposal) &&
                                Math.floor(
                                  (x.collected.at + 18000000) / 86400000,
                                ) ===
                                  Math.floor(
                                    (c.collected.at + 18000000) / 86400000,
                                  ),
                            )
                            .map((x: any) => (
                              <label className="inline" key={x.id}>
                                <input
                                  type="checkbox"
                                  name="stops"
                                  value={x.id}
                                />{" "}
                                Include {x.id} · {x.collected.kg} kg
                              </label>
                            ))}
                          {reason("Sample facility slip")}
                        </>,
                      )}
                    </>
                  )}
                  {W &&
                    c.disposal === "Review" &&
                    !c.review &&
                    action(
                      "appeal",
                      "Appeal decision",
                      reason("Please review the register"),
                    )}
                  {c.disposal === "Awaiting audit" && (
                    <p>Awaiting independent auditor.</p>
                  )}
                  {A && c.disposal === "Awaiting audit" && (
                    <>
                      <p>
                        Review the evidence first. A shared receipt decision
                        applies to every listed stop.
                      </p>
                      {action("approve", "Approve disposal", reason(""))}
                      {action("reject", "Return for correction", reason(""))}
                    </>
                  )}
                  {A &&
                    c.collected &&
                    !c.hazard &&
                    !c.baseline &&
                    action("baseline", "Record independent clean baseline")}
                  {A && <Inspections {...{ data, run, busy, when, c }} />}
                  {c.checks?.map((v: any, i: number) => (
                    <p key={i}>
                      {v.slot} ·{" "}
                      {c.place === places[0] ? "Park point" : "Street"}{" "}
                      {v.result} · Nearby {v.adjacent}
                      <br />
                      <small>
                        {when(v.at)} · {v.cycle || "Baseline"}
                      </small>
                    </p>
                  ))}
                  {A &&
                    action(
                      "advance",
                      "Advance demo clock",
                      field("Hours forward", "hours", [
                        "24",
                        "120",
                        "1",
                        "12",
                        "48",
                        "144",
                        "168",
                        "552",
                        "720",
                        "1440",
                      ]),
                    )}
                  {R &&
                    c.myOutcomes?.map((outcome: string, i: number) => (
                      <p className="hint" key={i}>
                        Private outcome · {outcome}
                      </p>
                    ))}
                  {c.review && (
                    <p className="alert">
                      Private review open · No automatic penalty.{" "}
                      {c.review.reason}
                    </p>
                  )}
                  {A &&
                    c.review &&
                    action("resolve", "Record outcome", reason(""))}
                  {(R || C) && !c.review && (
                    <details>
                      <summary>
                        {C
                          ? "Log private assisted concern"
                          : "Raise a private concern"}
                      </summary>
                      {action(
                        "concern",
                        "Open review",
                        reason("Pickup may have been missed"),
                      )}
                    </details>
                  )}
                  {C && c.collected && (
                    <p>
                      {c.disposal === "Verified"
                        ? "Review site checks with the auditor."
                        : "Await independent disposal review."}
                    </p>
                  )}
                  {W && c.disposal === "Awaiting audit" && (
                    <p>Check back after audit for corrections.</p>
                  )}
                  {A && !c.collected && (
                    <p>
                      Observe both locations from a safe distance and review
                      open concerns.
                    </p>
                  )}
                </div>
              </div>
              <div>
                <section className="card">
                  <h2>Evidence</h2>
                  {c.place === places[0] && c.reports?.length > 0 && (
                    <div className="samples">
                      <figure>
                        <img
                          src="/assets/before.svg"
                          alt="Sample bags beside a bin at the entrance"
                        />
                        <figcaption>Sample · Before</figcaption>
                      </figure>
                      {c.pickup === "Collected" && (
                        <figure>
                          <img
                            src="/assets/after.svg"
                            alt="Sample cleared pavement beside the bin"
                          />
                          <figcaption>Sample · After</figcaption>
                        </figure>
                      )}
                    </div>
                  )}
                  {c.reports?.map((v: any, i: number) => (
                    <p key={i}>
                      {v.source} · {when(v.at)} · {v.material} · {v.bags} bags
                      <br />
                      {v.note} · {v.evidence}
                    </p>
                  ))}
                  {c.parent && <p>Sample site inspection · {c.parent}</p>}
                  {c.collected ? (
                    <p>
                      Sample before + after · {c.collected.kg} kg{" "}
                      {c.collected.source} · {when(c.collected.at)}
                    </p>
                  ) : (
                    <p>
                      {c.pickup === "Collected"
                        ? "Collection recorded"
                        : c.clearedWithoutPickup
                          ? "Clear on inspection. No collection evidence."
                          : "Awaiting collection evidence"}
                    </p>
                  )}
                  {c.claims?.map((v: any, i: number) => (
                    <p key={i}>
                      {v.number} · {v.date} · {v.kg} kg · {v.result} ·{" "}
                      {v.reason} {v.decision}
                      {v.allocations?.length > 1 && (
                        <b>
                          {" "}
                          · Shared load ·{" "}
                          {v.allocations
                            .map((x: any) => x.id + " (" + x.kg + " kg)")
                            .join(" + ")}
                        </b>
                      )}
                    </p>
                  ))}
                  {A && (
                    <>
                      <h3>Read-only facility register</h3>
                      {data.register
                        .filter(
                          (v: any) =>
                            !c.collected ||
                            v.date ===
                              new Date(c.collected.at + 18000000)
                                .toISOString()
                                .slice(0, 10) ||
                            c.claims.some((x: any) => x.number === v.number),
                        )
                        .map((v: any) => (
                          <p key={v.number}>
                            {v.facility} · {v.number} · {v.date} · {v.vehicle} ·{" "}
                            {v.kg} kg
                          </p>
                        ))}
                    </>
                  )}
                </section>
                <section className="card">
                  <h2>Case timeline</h2>
                  {log(events.filter((e: any) => e.id === id))}
                </section>
              </div>
            </div>
          </div>
        </>
      )}
      {!W && role !== "Applicant" && (
        <section className="card">
          <h2>Previous cleanups</h2>
          {log(events.filter((e: any) => e.action === "history"))}
        </section>
      )}
      {(A || C) && (
        <details className="card">
          <summary>Audit history</summary>
          {["id", "role", "action"].map((k) => (
            <label key={k}>
              {k}
              <select
                onChange={(e) => filterBy({ ...filter, [k]: e.target.value })}
              >
                <option value="">All</option>
                {Array.from(new Set<string>(events.map((e: any) => e[k]))).map(
                  (v) => (
                    <option key={v}>{v}</option>
                  ),
                )}
              </select>
            </label>
          ))}
          {log(
            events.filter((e: any) =>
              Object.keys(filter).every(
                (k) => !filter[k] || filter[k] === e[k],
              ),
            ),
          )}
        </details>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
