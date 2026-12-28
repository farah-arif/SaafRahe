import { test } from "node:test";
import { strict as assert } from "node:assert";
import { chromium, type Page } from "playwright";
import {
  fixture,
  password,
  resident,
  coordinator,
  auditor,
} from "./fixture.ts";
import sharp from "sharp";
test("Urdu-first phone flow, resident photo, manual referral, auditor closure and public visibility", async () => {
  const f = await fixture();
  const browser = await chromium.launch({
    executablePath: process.env.PSK_CHROMIUM,
  });
  const errors: string[] = [];
  const phone = async (name: string, english = true) => {
    const p = await browser.newPage({
      viewport: { width: 375, height: 812 },
      locale: "en-PK",
    });
    p.setDefaultTimeout(5000);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(f.origin);
    await p.locator("[name=name]").waitFor();
    assert.equal(await p.locator("html").getAttribute("dir"), "rtl");
    if (english) await click(p, "English");
    await p.locator("[name=name]").fill(name);
    await p.locator("[name=password]").fill(password);
    await p.locator("[type=submit]").click();
    await p.getByText("Next street", { exact: false }).first().waitFor();
    await fits(p);
    return p;
  };
  const fits = async (p: Page) =>
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  const click = (p: Page, n: string) =>
    p.getByRole("button", { name: n, exact: true }).click();
  async function shot(p: Page, name: string) {
    if (process.env.SCREEN_DIR)
      await p.screenshot({
        path: process.env.SCREEN_DIR + "/" + name + ".png",
        fullPage: true,
      });
  }
  try {
    const r = await phone(resident.name, false);
    await shot(r, "urdu");
    await click(r, "English");
    await r.locator("input[name=main][value=waste]").check();
    await r.locator("input[name=near][value=clear]").check();
    await r.locator("input[type=file]").setInputFiles({
      name: "test.png",
      mimeType: "image/png",
      buffer: await sharp({
        create: { width: 1200, height: 600, channels: 3, background: "green" },
      })
        .png()
        .toBuffer(),
    });
    await r.locator(".preview").waitFor();
    await r.locator(".proof input[type=checkbox]").check();
    await click(r, "Send report");
    await r.getByRole("status").waitFor();
    await fits(r);
    const c = await phone(coordinator.name);
    await c.locator("[name=route]").selectOption("late");
    await c.locator("[name=authority]").selectOption("SSWMB");
    await c.locator("[name=result]").selectOption("claimedClear");
    await c.locator("[name=reference]").fill("SIM-12");
    await click(c, "Save contact");
    await c.getByText("Needs inspection", { exact: true }).waitFor();
    await fits(c);
    await shot(c, "coordinator");
    const a = await phone(auditor.name);
    await click(a, "History");
    await a.locator("summary").filter({ hasText: "Actions" }).click();
    await click(a, "Photo");
    await a.locator(".preview").waitFor();
    await click(a, "Inspect");
    for (const n of ["main", "near"])
      await a.locator("input[name=" + n + "][value=clear]").check();
    await click(a, "Save inspection");
    await a.getByText("Both clear at last check").waitFor();
    await click(a, "Results");
    await a.getByText("Day 90").waitFor();
    await fits(a);
    await shot(a, "results");
    await click(c, "Refresh");
    await c.getByText("Both clear at last check").waitFor();
    await click(c, "Results");
    await c.getByText("Public visibility").click();
    await c.locator("article input[type=checkbox]").check();
    await click(c, "Publish results");
    await c.getByText("Hide results").waitFor({ state: "attached" });
    await click(r, "Sign out");
    await r.locator("[name=name]").waitFor();
    await click(r, "Results");
    await r.getByText(/Park gate/).click();
    await r.getByText("Did it stay clean?").waitFor();
    await fits(r);
    await r.setViewportSize({ width: 1280, height: 820 });
    await click(r, "Sign in");
    await shot(r, "welcome");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await f.close();
  }
});
