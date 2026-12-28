import type { Published, Detail } from "../src/views.ts";
import { t, Score, date, title } from "./shared.tsx";
import { midnight } from "../src/model.ts";
export function Results({
  data,
}: {
  data: Pick<Published, "recent" | "compare"> & Partial<Detail["metrics"]>;
}) {
  const { recent, compare, checks, community, firstWaste } = data;
  return (
    <>
      <h2>{t("کیا صفائی برقرار رہی؟", "Did it stay clean?")}</h2>
      {firstWaste !== null && firstWaste !== undefined && (
        <div className="warn">
          {t(
            "تازہ صفائی یا تبدیلی کے بعد پہلی بار کچرا نظر آیا، دن",
            "First waste observed after the latest clearance or change on day",
          )}{" "}
          {firstWaste}.{" "}
          {t("اصل وقت نامعلوم ہے۔", "The exact return time is unknown.")}
        </div>
      )}
      <div className="grid">
        <Score
          label={t(
            "آزاد معائنہ · گزشتہ ۲۸ مکمل دن",
            "Auditor · last 28 full days",
          )}
          s={recent}
        />
        {community && (
          <Score
            label={t("مقامی اطلاع · الگ نتیجہ", "Community · separate result")}
            s={community}
          />
        )}
      </div>
      <p>
        {t(
          "سبز دونوں جگہوں پر صفائی، نارنجی کچرا، سرمئی نامعلوم۔ آج کا دن شامل نہیں۔",
          "Green counts days both places were clear, orange counts waste and grey means unknown. Today is excluded.",
        )}
      </p>
      {!!checks?.length && (
        <>
          <h3>
            {t(
              "تازہ ترین صفائی یا تبدیلی کے بعد",
              "Checks after the latest clearance or change",
            )}
          </h3>
          {checks.map((o) => (
            <div className="line" key={o.offset}>
              <b>
                {t("دن", "Day")} {o.offset}
              </b>
              <span>{date(midnight(o.date)).split(",")[0]}</span>
              <span className={"tag " + o.state}>{title(o.state)}</span>
            </div>
          ))}
        </>
      )}
      {compare && (
        <>
          <h3>{t("تبدیلی سے پہلے اور بعد", "Before and after the change")}</h3>
          <small>{date(compare.started)}</small>
          {compare.after.length > 0 ? (
            <div className="grid">
              <Score label={t("پہلے", "Before")} s={compare.before} />
              <Score label={t("بعد", "After")} s={compare.after} />
            </div>
          ) : (
            <p>
              {t(
                "پہلے مکمل دن کا انتظار ہے۔",
                "Waiting for the first full day.",
              )}
            </p>
          )}
          <p>
            {t(
              "برابر مدت میں معائنے کا خلاصہ ہے۔ وجہ ثابت نہیں ہوتی۔",
              "Equal windows of up to 14 days. These observations cannot establish a cause.",
            )}
          </p>
        </>
      )}
    </>
  );
}
