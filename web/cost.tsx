import { useState } from "react";
import { budget, example } from "../src/cost.ts";
import { t } from "./shared.tsx";
export function Calculator() {
  const [data, update] = useState(example);
  const money = (x: number) => "PKR " + x.toLocaleString("en-PK");
  const b = budget(data);
  const labels = {
    sites: t("جگہیں", "Site pairs"),
    visits: t("ہر جگہ کے ماہانہ معائنے", "Checks per pair / month"),
    perVisit: t("سفر سمیت فی معائنہ خرچ", "Cost per check with travel"),
    hours: t("انتظامی گھنٹے", "Coordination hours"),
    perHour: t("فی گھنٹہ خرچ", "Cost per hour"),
    overhead: t("ہوسٹنگ اور دیگر خرچ", "Hosting and other costs"),
    offer: t("ادارے کی ماہانہ پیشکش", "Monthly offer from buyer"),
  };
  return (
    <details>
      <summary>{t("ماہانہ خرچ کا تخمینہ", "Monthly cost calculator")}</summary>
      <p>
        {t(
          "یہ فرضی رقم ہے۔ اصل نرخ درج کریں۔ یہ اعداد محفوظ نہیں ہوں گے۔",
          "Example amounts in PKR. Replace with quotes. Values stay on this screen and reset when you leave.",
        )}
      </p>
      <div className="grid">
        {(Object.keys(data) as (keyof typeof data)[]).map((k) => (
          <label key={k}>
            {labels[k]}
            <input
              type="number"
              min={k === "sites" || k === "visits" ? 1 : 0}
              value={Number.isNaN(data[k]) ? "" : data[k]}
              onChange={(e) => update({ ...data, [k]: e.target.valueAsNumber })}
            />
          </label>
        ))}
      </div>
      {b ? (
        <>
          <div className="line">
            {b.count} {t("معائنے", "checks")} <bdi>{money(b.field)}</bdi>
          </div>
          <div className="line">
            {t("انتظام", "Coordination")} <bdi>{money(b.coord)}</bdi>
          </div>
          <div className="line">
            {t("کل لاگت", "Total monthly cost")}{" "}
            <strong dir="ltr">{money(b.total)}</strong>
          </div>
          <div className="line">
            {t("فی جگہ لاگت", "Break-even per pair")}{" "}
            <bdi>{money(b.perSite)}</bdi>
          </div>
          <div className="line">
            {t("باقی رقم", "Balance")} <bdi>{money(b.balance)}</bdi>
          </div>
          <div className={b.extraBalance < 0 ? "warn" : "note"}>
            {t(
              "ہر جگہ دو اضافی معائنوں کے بعد باقی رقم",
              "Balance with two more checks per pair",
            )}{" "}
            <bdi>{money(b.extraBalance)}</bdi>
          </div>
        </>
      ) : (
        <p role="alert">
          {t(
            "درست اعداد درج کریں۔",
            "Check inputs. Use whole numbers, 1–100 pairs and 1–31 checks.",
          )}
        </p>
      )}
      <p>
        {t(
          "صفائی یا تلفی شامل نہیں۔",
          "Excludes hauling and disposal. Reporting stays free.",
        )}
      </p>
      <button onClick={() => update(example)}>
        {t("مثال واپس لائیں", "Reset example")}
      </button>
    </details>
  );
}
