import test from "node:test";
import assert from "node:assert/strict";
import { type Page } from "playwright";
import { run, login, button, see, shot } from "./browser.ts";
const select = (p: Page, n: string, v: string) =>
  p
    .locator("[name=" + n + "]")
    .first()
    .selectOption(v);
const save = async (p: Page, name: string) => {
  const ready = p.waitForResponse((r) => r.url().endsWith("/api/view"));
  await button(p, name);
  await ready;
  await p
    .getByRole("button", { name: "Working…" })
    .first()
    .waitFor({ state: "hidden" });
};
test(
  "five isolated sessions complete judge story and fail closed offline",
  { timeout: 180000 },
  () =>
    run(async (url, browser) => {
      const r = await login(browser, url, "sana", 360);
      await see(r, "Previous cleanups");
      await save(r, "Save report");
      await see(r, "QP-101 · Reported");
      await r.reload();
      await see(r, "Bags beside the gate");
      await shot(r, "resident-mobile");
      const o = await login(browser, url, "omar");
      await o.getByText("Monthly cost & funding", { exact: false }).click();
      await see(o, "PKR 15,000 shortfall");
      await o.getByLabel("Paying households", { exact: true }).fill("150");
      await save(o, "Save monthly scenario");
      await o.getByText("Monthly cost & funding", { exact: false }).click();
      await o.getByText("Log assisted report").click();
      await save(o, "Save report");
      await see(o, "Phone ·");
      await button(o, "Assign pickup");
      await see(o, "Blocked —");
      await select(o, "partner", "Green Route");
      await select(o, "facility", "Harbor Recovery");
      await save(o, "Assign pickup");
      const b = await login(browser, url, "bilal");
      await see(b, "Not approved");
      const w = await login(browser, url, "ali");
      await r.context().tracing.stop();
      await w.context().tracing.stop();
      const code = await w.getByTestId("code").innerText();
      await r.goto(url + "/check");
      await r.locator("[name=code]").fill("INVALID");
      await button(r, "Check reference");
      await see(r, "Unable to verify");
      await r.locator("[name=code]").fill(code);
      let release!: () => void;
      const delayed = new Promise<void>((resolve) => (release = resolve));
      let signal!: () => void;
      const intercepted = new Promise<void>((resolve) => (signal = resolve));
      await r.route(
        "**/api/check",
        async (route) => {
          const response = await route.fetch();
          signal();
          await delayed;
          await route.fulfill({ response });
        },
        { times: 1 },
      );
      await button(r, "Check reference");
      await intercepted;
      await r.locator("[name=code]").fill("CHANGED");
      release();
      await see(r, "Unable to verify");
      assert.equal(
        await r.getByText("Current assignment", { exact: false }).count(),
        0,
      );
      await r.locator("[name=code]").fill(code);
      await button(r, "Check reference");
      await see(r, "Current assignment");
      await r.context().setOffline(true);
      await see(r, "Unable to verify");
      assert.equal(
        await r.getByText("Current assignment", { exact: false }).count(),
        0,
      );
      await r.context().setOffline(false);
      await r.goto(url + "/app");
      for (const p of [r, w])
        await p.context().tracing.start({
          sources: false,
          snapshots: false,
          screenshots: false,
        });
      await save(w, "Record arrival");
      await save(w, "Record collection");
      await w.locator("[name=number]").fill("HR100");
      await save(w, "Submit ticket");
      await see(w, "Already used");
      await shot(w, "receipt-review");
      await w.locator("[name=number]").fill("HR200");
      await save(w, "Submit ticket");
      await see(w, "Awaiting independent");
      const h = await login(browser, url, "hina");
      await shot(h, "register");
      await h
        .locator("form")
        .filter({ hasText: "Approve disposal" })
        .locator("[name=reason]")
        .fill("Sample slip and register match");
      await save(h, "Approve disposal");
      await h
        .locator(".statuses")
        .getByText("Verified", { exact: true })
        .waitFor();
      await save(h, "Record independent clean baseline");
      await r.getByText("Raise a private concern").click();
      await save(r, "Open review");
      await h.reload();
      const resolution = h
        .locator("form")
        .filter({ hasText: "Record outcome" })
        .locator("[name=reason]");
      assert.equal(await resolution.inputValue(), "");
      await resolution.fill("Verified trip stands after evidence review");
      await save(h, "Record outcome");
      await see(h, "Verified trip stands");
      await save(h, "Advance demo clock");
      await select(h, "result", "Clean");
      await select(h, "adjacent", "Clean");
      await save(h, "Save inspection");
      await save(h, "Advance demo clock");
      await select(h, "slot", "Extra");
      await select(h, "result", "Waste returned");
      await select(h, "adjacent", "Clean");
      await save(h, "Save inspection");
      await see(h, "New incident QP-102");
      await see(h, "7d ·");
      await see(h, "Pending");
      await shot(h, "timeline");
      await o.reload();
      await see(o, "Possible schedule gap");
      await save(o, "Assign to me");
      await see(o, "Next inspection");
      await o.getByText("Audit history").click();
      await see(o, "Linked QP-102");
      await shot(o, "prevention");
      await h.reload();
      await button(h, "QP-101 · Collected");
      await select(h, "hours", "120");
      await save(h, "Advance demo clock");
      await select(h, "slot", "7d");
      await select(h, "result", "Clean");
      await select(h, "adjacent", "Waste returned");
      await save(h, "Save inspection");
      await see(h, "7d · Park point Clean");
      await o.reload();
      await see(o, "Waste observed during follow-up");
      await see(o, "1/3");
      await shot(o, "outcomes");
      await r.goto(url);
      await r.keyboard.press("Tab");
      assert.equal(
        await r.evaluate(() => document.activeElement?.tagName),
        "A",
      );
      await shot(r, "home-mobile");
    }),
);

test(
  "playable day-seven scenario goes from partner pause to reviewed change and paired inspection on mobile",
  { timeout: 150000 },
  () =>
    run(async (url, browser) => {
      const { story } = await import("./story.ts");
      await story();
      const o = await login(browser, url, "omar", 360);
      await see(o, "1/3");
      await o.getByText("Collection availability & escalation").click();
      await o
        .getByLabel("Reason for change")
        .fill("Receiving point temporarily unavailable");
      await save(o, "Switch to monitoring only");
      await see(o, "uncollected assignments");
      assert.equal(
        await o
          .getByRole("button", { name: "Assign pickup", exact: true })
          .count(),
        0,
      );
      await shot(o, "monitoring-mobile");
      await o
        .getByLabel("Reason for change")
        .fill("Receiving agreement restored");
      await save(o, "Restore demo partner");
      await select(o, "cause", "Missed route");
      await o
        .getByLabel("Observed evidence")
        .fill("Crew log and gate count both show the missed stop");
      await o.getByLabel("Alternative explanation").fill("Unrelated litter");
      await o
        .getByLabel("Proposed action")
        .fill("Test a new morning pickup window");
      await save(o, "Send for independent review");
      const h = await login(browser, url, "hina");
      await select(h, "slot", "Review");
      await select(h, "result", "Waste returned");
      await select(h, "adjacent", "Clean");
      await save(h, "Save inspection");
      await h.getByLabel("Evidence decision").selectOption("Supported");
      await h
        .getByLabel("Independent review notes")
        .fill("Compared sample observations with route log");
      await save(h, "Review finding");
      await o.reload();
      await o.getByLabel("Change type").selectOption("Service change");
      await o
        .getByLabel("What was actually done?")
        .fill("Coordinator confirmed new route and pickup time");
      await save(o, "Record implementation");
      await see(o, "Awaiting first visit");
      await h.reload();
      await save(h, "Advance demo clock");
      await h.getByLabel("Inspection schedule").selectOption("Intervention");
      await select(h, "slot", "24h");
      await select(h, "result", "Clean");
      await select(h, "adjacent", "Clean");
      await save(h, "Save inspection");
      await see(h, "Clear at sampled visits");
      await o.reload();
      await see(o, "1/1 checked days clear");
      await o.setViewportSize({ width: 1366, height: 880 });
      await shot(o, "intervention");
      await o.getByText("Monthly cost & funding", { exact: false }).click();
      await o.getByLabel("Paying households", { exact: true }).fill("100");
      await see(o, "PKR 15,000 shortfall");
      await shot(o, "funding");
      const second = await login(browser, url, "sadia");
      await button(second, "QP-101 · Collected");
      await second
        .getByLabel("Cross-check result")
        .selectOption("Corroborated");
      await second
        .getByLabel("Independent evidence")
        .fill("Reviewed duplicate history and supporting register");
      await save(second, "Save second check");
      await see(second, "Corroborated");
    }),
);
