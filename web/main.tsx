import { Calculator } from "./cost.tsx";
import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState } from "react";
import {
  LogOut,
  RefreshCcw,
  MapPin,
  ArrowUpRight,
  Plus,
  ShieldCheck,
} from "lucide-react";
import {
  t,
  ur,
  language,
  title,
  message,
  api,
  date,
  Form,
  Field,
  Pages,
  type Send,
} from "./shared.tsx";
import { NewSite, Observe, Service, Plan, Reviews } from "./forms.tsx";
import { Results } from "./score.tsx";
import type { Agenda } from "../src/calendar.ts";
import { midnight, type Actor } from "../src/model.ts";
import type { Directory, Detail, Published, Tasks } from "../src/views.ts";
import type { Reply } from "../src/store.ts";

function Welcome({ enter }: { enter: (u: Actor) => void }) {
  const [phone, contact] = useState("");
  useEffect(() => {
    api<{ phone?: string }>("contact")
      .then((v) => contact(v.phone ?? ""))
      .catch(() => {});
  }, []);
  const [tab, choose] = useState("login"),
    [match, show] = useState<{
      place: string;
      area: string;
      vehicle: string;
      end: number;
    }>(),
    [list, set] = useState<Directory>(),
    [page, go] = useState(0),
    [data, view] = useState<Published>(),
    [problem, fail] = useState("");
  useEffect(() => {
    if (tab === "public")
      api<Directory>("public?page=" + page)
        .then(set)
        .catch(() => fail("retry"));
  }, [tab, page]);
  return (
    <>
      <div className="welcome">
        <div className="intro">
          <span className="kicker">
            {t("کراچی · محلے کی نگرانی", "KARACHI  /  NEIGHBOURHOOD WATCH")}
          </span>
          <h1>
            {t("صرف صاف ہو نہیں، صاف رہے۔", "Did the street stay clean?")}
          </h1>
          <p>
            {t(
              "صفائی کے بعد اپنی گلی اور اس کے آس پاس کی خبر دیں۔",
              "Report what you see after pickup at the original spot and the next street.",
            )}
          </p>
          <img className="park" alt="" src="/park.svg" />
        </div>
        <article>
          <nav>
            {[
              ["login", t("داخل ہوں", "Sign in")],
              ["check", t("کوڈ چیک کریں", "Check code")],
              ["public", t("نتائج", "Results")],
            ].map(([i, v]) => (
              <button
                key={i}
                className={i === tab ? "chosen" : ""}
                onClick={() => {
                  choose(i);
                  view(undefined);
                  show(undefined);
                }}
              >
                {v}
              </button>
            ))}
          </nav>
          {tab === "login" ? (
            <>
              <h2>{t("اپنے محلے کی خبر دیں", "Your neighbourhood")}</h2>
              <Form
                label={t("داخل ہوں", "Sign in")}
                submit={async (v) => enter(await api<Actor>("login", v))}
              >
                <Field name="name" label={t("اکاؤنٹ کا نام", "Account name")} />
                <Field
                  name="password"
                  type="password"
                  label={t("پاس ورڈ", "Password")}
                  max={128}
                />
              </Form>
              <p>
                {t(
                  "اکاؤنٹ کے لیے مقامی منتظم سے رابطہ کریں۔ اطلاع دینا مفت ہے۔",
                  "Ask the local coordinator for an account. Reporting is free.",
                )}
              </p>
            </>
          ) : tab === "check" ? (
            <>
              <h2>
                <ShieldCheck size={20} /> {t("گاڑی کا حوالہ", "Check a pickup")}
              </h2>
              <Form
                label={t("چیک کریں", "Check now")}
                submit={async (v) => {
                  show(undefined);
                  show(await api("check", v));
                }}
              >
                <Field
                  name="code"
                  max={32}
                  label={t("ٹیم کا کوڈ", "Crew code")}
                />
              </Form>
              {match && (
                <div className="note">
                  {match.place} · {match.area}
                  <br />
                  {match.vehicle} · {date(match.end)}
                </div>
              )}
              <p>
                {t(
                  "یہ کوڈ صرف مقررہ کام کا ہے۔ شناخت ثابت نہیں ہوتی۔ رقم نہ دیں۔",
                  "A match only confirms an assignment. It cannot prove identity. Do not pay.",
                )}
              </p>
            </>
          ) : (
            <>
              <h2>{t("عوامی نتائج", "Public results")}</h2>
              {problem && message(problem)}
              {data ? (
                <>
                  <button onClick={() => view(undefined)}>
                    {t("واپس", "Back")}
                  </button>
                  <h3>
                    {data.name} · {data.nearby}
                  </h3>
                  {data.open && (
                    <p className="warn">{t("کھلی اطلاع", "Open report")}</p>
                  )}
                  <Results data={data} />
                </>
              ) : (
                <>
                  {list?.items.map((s) => (
                    <button
                      className="line"
                      key={s._id}
                      onClick={() =>
                        api<Published>("public/" + s._id)
                          .then(view)
                          .catch(() => fail("missing"))
                      }
                    >
                      {s.name} · {s.area} <ArrowUpRight size={16} />
                    </button>
                  ))}
                  {list && !list.items.length && (
                    <p>
                      {t(
                        "ابھی کوئی نتیجہ جاری نہیں ہوا۔",
                        "No results have been published.",
                      )}
                    </p>
                  )}
                  <Pages page={page} more={!!list?.more} go={go} />
                </>
              )}
            </>
          )}
        </article>
      </div>
      <footer>
        {phone && (
          <a href={"tel:" + phone}>
            {t("مقامی ٹیم کو اطلاع دیں", "Call the local team")}{" "}
            <bdi>{phone}</bdi>
          </a>
        )}
        <a href="tel:1128">
          {t("کچرے کی شکایت · ۱۱۲۸", "SSWMB complaints · 1128")}
        </a>
        <a href="https://sswmb.gos.pk/contact-us/">
          {t("بورڈ سے رابطہ", "Board contacts")}
        </a>
        <span>
          {t("یہ سرکاری ویب سائٹ نہیں ہے۔", "Independent community project")}
        </span>
      </footer>
    </>
  );
}
function History({ d, send, u }: { d: Detail; send: Send; u: Actor }) {
  const [photo, open] = useState(""),
    [err, fail] = useState(false);
  return (
    <>
      <h2>{t("پچھلی اطلاعات", "Recent observations")}</h2>
      <small>
        {d.site.name} / {d.site.nearby}
      </small>
      {d.visits.map((v) => (
        <div className="line" key={v._id}>
          <div>
            {title(v.source)} · {title(v.channel)}
            <br />
            <small>
              {date(v.at)} {v.proximity && title(v.proximity)}
            </small>
          </div>
          <div>
            <span className={"tag " + v.main}>{title(v.main)}</span> /{" "}
            <span className={"tag " + v.near}>{title(v.near)}</span>
          </div>
        </div>
      ))}
      {!d.visits.length && (
        <p>{t("کوئی اطلاع نہیں۔", "No reports on this page.")}</p>
      )}
      {d.events.length > 0 && (
        <details>
          <summary>{t("کارروائیاں اور ثبوت", "Actions and evidence")}</summary>
          {d.events.map((e) => (
            <div key={e._id}>
              <div className="line">
                <span>
                  {title(e.action)} <small>{date(e.at)}</small>
                  <br />
                  {e.detail?.split(" · ").map(title).join(" · ")}
                </span>
                {u.role === "auditor" && e.photo && (
                  <button
                    onClick={() => {
                      fail(false);
                      open(photo === e.photo ? "" : e.photo!);
                    }}
                  >
                    {t("تصویر", "Photo")}
                  </button>
                )}
              </div>
              {e.photo &&
                e.photo === photo &&
                (err ? (
                  <small>
                    {t("تصویر دستیاب نہیں۔", "Photo expired or removed.")}
                  </small>
                ) : (
                  <>
                    <img
                      alt={t("ثبوت", "Evidence")}
                      className="preview"
                      src={"/api/photos/" + photo}
                      onError={() => fail(true)}
                    />
                    <Form
                      label={t("تصویر حذف کریں", "Remove photo")}
                      submit={async () => send({ action: "withdraw", photo })}
                    >
                      <label className="check">
                        <input required type="checkbox" />
                        {t("مستقل حذف کی تصدیق", "Confirm permanent removal")}
                      </label>
                    </Form>
                  </>
                ))}
            </div>
          ))}
        </details>
      )}
    </>
  );
}
const labels = () => ({
  observe: t("اطلاع", "Report"),
  audit: t("معائنہ", "Inspect"),
  service: t("کارروائی", "Service"),
  plan: t("وجہ", "Prevention"),
  results: t("نتائج", "Results"),
  history: t("ریکارڈ", "History"),
  review: t("نجی پیغام", "Private review"),
});
type Tab = keyof ReturnType<typeof labels>;
function Workspace({ u, exit }: { u: Actor; exit: () => void }) {
  const coord = u.role === "coordinator",
    worker = u.role === "worker",
    auditor = u.role === "auditor";
  const tabs: Tab[] = coord
    ? ["service", "observe", "plan", "results", "history"]
    : auditor
      ? ["audit", "review", "plan", "results", "history"]
      : worker
        ? ["service", "review", "history"]
        : ["observe", "results", "history", "review"];
  const [list, setList] = useState<Directory>(),
    [id, select] = useState(""),
    [d, detail] = useState<Detail>(),
    [tab, switchTab] = useState<Tab>(tabs[0]),
    [page, go] = useState(0),
    [directory, move] = useState(0),
    [tick, bump] = useState(0),
    [problem, fail] = useState(""),
    [notice, saved] = useState(""),
    [tasks, queue] = useState<Tasks>(),
    [taskPage, advance] = useState(0);
  const [agenda, calendar] = useState<Agenda>(),
    [calendarPage, turn] = useState(0);
  useEffect(() => {
    if (!coord && !auditor) return;
    let live = true;
    api<Agenda>("agenda?page=" + calendarPage)
      .then((v) => {
        if (live) calendar(v);
      })
      .catch(error);
    return () => {
      live = false;
    };
  }, [calendarPage, tick]);
  const pending = useRef<{ payload: string; key: string } | null>(null);
  function error(e: Error) {
    if (e.message === "session") exit();
    else fail(e.message);
  }
  useEffect(() => {
    let live = true;
    api<Directory>("sites?page=" + directory)
      .then((v) => {
        if (live) {
          setList(v);
          select(
            (current) => current || v.items[0]?._id || (coord ? "new" : ""),
          );
        }
      })
      .catch(error);
    return () => {
      live = false;
    };
  }, [directory, tick]);
  useEffect(() => {
    let live = true;
    if (!id || id === "new") {
      detail(undefined);
      return;
    }
    api<Detail>("sites/" + id + "?page=" + page)
      .then((v) => {
        if (live) detail(v);
      })
      .catch(error);
    return () => {
      live = false;
    };
  }, [id, page, tick]);
  useEffect(() => {
    if (u.role === "resident") return;
    let live = true;
    api<Tasks>("tasks?page=" + taskPage)
      .then((t) => {
        if (live) queue(t);
      })
      .catch(error);
    return () => {
      live = false;
    };
  }, [taskPage, tick]);
  function change(next: string) {
    select(next);
    go(0);
    switchTab(tabs[0]);
    fail("");
    saved("");
    if (next !== id) detail(undefined);
  }
  function refresh() {
    fail("");
    go(0);
    bump((x) => x + 1);
  }
  const send: Send = async (obj) => {
    const payload = obj.action === "site" ? obj : { site: id, ...obj },
      text = JSON.stringify(payload);
    if (pending.current?.payload !== text)
      pending.current = { payload: text, key: crypto.randomUUID() };
    try {
      const r = await api<Reply>("actions", payload, pending.current.key);
      pending.current = null;
      select(r.site);
      if (obj.action === "site") {
        move(0);
        switchTab("observe");
      }
      saved(
        t("محفوظ ہو گیا", "Saved") +
          (r.caseId ? " · " + r.caseId.slice(0, 8) : ""),
      );
      refresh();
      window.scrollTo(0, 0);
    } catch (e) {
      if ((e as Error).message === "session") exit();
      throw e;
    }
  };
  const current = id === d?.site._id ? d : undefined;
  const a = current?.active;
  return (
    <>
      <div className="row user">
        <strong>
          {title(u.role)} · <bdi>{u.name}</bdi>
        </strong>
        <div className="row">
          <button aria-label={t("تازہ کریں", "Refresh")} onClick={refresh}>
            <RefreshCcw size={17} />
          </button>
          <button onClick={exit}>
            <LogOut size={16} />
            {t("باہر", "Sign out")}
          </button>
        </div>
      </div>
      {problem && (
        <p role="alert" className="warn">
          {message(problem)}
        </p>
      )}
      {notice && (
        <p className="note" role="status">
          {notice}
        </p>
      )}
      <div className="desk">
        <aside>
          <label className="station">
            <MapPin size={17} /> {t("جگہ", "Location")}
            <select value={id} onChange={(e) => change(e.target.value)}>
              {id === "new" && (
                <option value="new">{t("نئی جگہ", "New site")}</option>
              )}
              {current && !list?.items.some((v) => v._id === id) && (
                <option value={id}>{current.site.name}</option>
              )}
              {list?.items.map((v) => (
                <option value={v._id} key={v._id}>
                  {v.name} · {v.area}
                </option>
              ))}
            </select>
          </label>
          <Pages
            page={directory}
            more={!!list?.more}
            go={(v) => {
              select("");
              move(v);
            }}
          />
          {coord && (
            <button onClick={() => change("new")}>
              <Plus size={16} />
              {t("جگہ شامل کریں", "Add site")}
            </button>
          )}
          {tasks && (
            <details>
              <summary>{t("کھلے کام", "Open cases")}</summary>
              {!tasks.items.length && (
                <p>{t("کوئی کام نہیں۔", "Nothing due.")}</p>
              )}
              {tasks.items.map((v) => (
                <button
                  className="line"
                  key={v.site}
                  onClick={() => change(v.site)}
                >
                  {v.name} <small>{date(v.due)}</small>
                </button>
              ))}
              <Pages page={taskPage} more={tasks.more} go={advance} />
            </details>
          )}
          {agenda && (
            <details>
              <summary>{t("معائنے کا شیڈول", "Inspection schedule")}</summary>
              {agenda.items.map((v) => (
                <button
                  className="line"
                  key={v.id}
                  onClick={() => {
                    change(v.site);
                    switchTab(auditor ? "audit" : "results");
                  }}
                >
                  <span>
                    {v.name} · {title(v.from)} {v.offset || ""}
                  </span>
                  <small>
                    {date(midnight(v.date)).split(",")[0]} · {title(v.state)}
                  </small>
                </button>
              ))}
              {!agenda.items.length && (
                <small>
                  {t("کوئی معائنہ طے نہیں۔", "No checks scheduled.")}
                </small>
              )}
              <Pages page={calendarPage} more={agenda.more} go={turn} />
            </details>
          )}
          {coord && <Calculator />}
        </aside>
        <article>
          {id === "new" && coord ? (
            <NewSite send={send} />
          ) : !current ? (
            <p>
              {list?.items.length === 0
                ? t(
                    "منتظم سے جگہ شامل کروائیں۔",
                    "Ask the coordinator to register a site.",
                  )
                : "…"}
            </p>
          ) : (
            <>
              <div className="headline">
                <div>
                  <h2>{current.site.name}</h2>
                  <small>
                    {t("ساتھ", "With")} {current.site.nearby}
                  </small>
                </div>
                <span className={"tag " + (a ? "waste" : "")}>
                  {a
                    ? title(a.status)
                    : current.previous
                      ? title("closed")
                      : t("پہلی اطلاع باقی ہے", "Awaiting first report")}
                </span>
              </div>
              {a && (
                <div className="meta">
                  <bdi>#{a._id.slice(0, 8)}</bdi> · {a.reports}{" "}
                  {t("اطلاعات", a.reports === 1 ? "report" : "reports")}{" "}
                  {a.parent && (
                    <>
                      {" "}
                      · {t("پچھلا کیس", "Previous case")}{" "}
                      <bdi>#{a.parent.slice(0, 8)}</bdi>
                    </>
                  )}
                  {u.role !== "resident" && (
                    <>
                      <br />
                      {a.due <= current.now
                        ? t("وقت گزر گیا", "Overdue")
                        : t("اگلا رابطہ", "Follow up")}{" "}
                      · {date(a.due)}
                    </>
                  )}
                </div>
              )}
              {a?.hazard && (
                <div className="warn">
                  {t(
                    "خطرہ ہے۔ دور رہیں اور ماہر ٹیم کو بلائیں۔",
                    "Stay away. Specialist response required.",
                  )}
                </div>
              )}
              {current.spot && (
                <p className="note">
                  {t(
                    "مقامی اطلاع کی آزاد تصدیق درکار ہے۔",
                    "Community report selected for an independent check.",
                  )}
                </p>
              )}
              <nav>
                {tabs.map((i) => (
                  <button
                    className={tab === i ? "chosen" : ""}
                    key={i}
                    onClick={() => {
                      switchTab(i);
                      go(0);
                      saved("");
                    }}
                  >
                    {labels()[i]}
                  </button>
                ))}
              </nav>
              <div key={id + tab + current.now}>
                {(tab === "observe" || tab === "audit") && (
                  <Observe u={u} d={current} send={send} />
                )}
                {tab === "service" && <Service u={u} d={current} send={send} />}
                {tab === "plan" && <Plan u={u} d={current} send={send} />}
                {tab === "review" && <Reviews u={u} d={current} send={send} />}
                {tab === "history" && <History d={current} u={u} send={send} />}
                {tab === "results" && (
                  <>
                    <Results data={current.metrics} />
                    {coord && (
                      <details>
                        <summary>
                          {t("عوامی نتائج", "Public visibility")}
                        </summary>
                        <Form
                          label={
                            current.site.published
                              ? t("نتائج چھپائیں", "Hide results")
                              : t("نتائج جاری کریں", "Publish results")
                          }
                          submit={() =>
                            send({
                              action: "publish",
                              enabled: !current.site.published,
                            })
                          }
                        >
                          <label className="check">
                            <input required type="checkbox" />
                            {t(
                              "مقام اور مجموعی نتائج کی اشاعت کا فیصلہ مجاز ہے۔",
                              "I am authorized to change visibility of landmarks and aggregate results.",
                            )}
                          </label>
                        </Form>
                      </details>
                    )}
                  </>
                )}
                {["history", "review"].includes(tab) && (
                  <Pages page={page} more={current.more} go={go} />
                )}
              </div>
            </>
          )}
        </article>
      </div>
    </>
  );
}
function App() {
  const [u, enter] = useState<Actor>(),
    [, render] = useState(0),
    [ready, start] = useState(false),
    [warning, warn] = useState("");
  useEffect(() => {
    api<Actor>("me")
      .then(enter)
      .catch(() => {})
      .finally(() => start(true));
  }, []);
  async function exit() {
    try {
      await api("logout", {});
      warn("");
    } catch {
      warn(
        t(
          "سیشن بند ہونے کی تصدیق نہیں ہوئی۔ براؤزر کا ڈیٹا صاف کریں۔",
          "Sign-out unconfirmed. Clear site data on shared devices.",
        ),
      );
    }
    enter(undefined);
  }
  return (
    <main>
      <header>
        <div className="brand" dir="ltr">
          <img src="/logo.svg" alt="" />
          SaafRahe
        </div>
        <button
          className="lang"
          onClick={() => {
            language(!ur);
            render((i) => i + 1);
          }}
        >
          {t("English", "اردو")}
        </button>
      </header>
      {warning && <p role="alert">{warning}</p>}
      {ready &&
        (u ? <Workspace u={u} exit={exit} /> : <Welcome enter={enter} />)}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
