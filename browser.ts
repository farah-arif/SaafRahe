import { database } from "./db.ts";
import { server } from "./server.ts";
import { chromium, type Browser, type Page } from "playwright";
import { existsSync, mkdirSync } from "node:fs";
import { once } from "node:events";
import assert from "node:assert/strict";
export async function run(
  fn: (url: string, browser: Browser, errors: string[]) => Promise<void>,
) {
  const stop = await database("test"),
    app = server().listen(0, "127.0.0.1");
  let browser: Browser | undefined;
  try {
    if (!app.listening) await once(app, "listening");
    const url = "http://127.0.0.1:" + (app.address() as any).port;
    browser = await chromium.launch({
      executablePath:
        process.env.PSK_CHROMIUM ??
        (existsSync("/usr/lib/chromium/chromium") &&
        existsSync("/usr/bin/chromium")
          ? "/usr/bin/chromium"
          : undefined),
    });
    const errors: string[] = [];
    browser.on("context", (context) =>
      context.on("page", (page) =>
        page.on("pageerror", (e) => errors.push(e.message)),
      ),
    );
    await fn(url, browser, errors);
    assert.deepEqual(errors, []);
  } catch (e) {
    mkdirSync("test-results", { recursive: true });
    for (const [i, c] of (browser?.contexts() || []).entries()) {
      for (const p of c.pages())
        await p
          .screenshot({
            path: "test-results/" + i + ".png",
            mask: [p.locator("input,[data-testid=code],.good")],
          })
          .catch(() => {});
      await c.tracing
        .stop({ path: "test-results/" + i + ".zip" })
        .catch(() => {});
    }
    throw e;
  } finally {
    await browser?.close();
    app.close();
    await stop();
  }
}
export const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).click();
export const see = (p: Page, text: string) =>
  p
    .getByText(text, { exact: false })
    .filter({ visible: true })
    .first()
    .waitFor({ state: "visible" });
export async function login(
  browser: Browser,
  url: string,
  name: string,
  width = 1366,
) {
  const p = await browser.newPage({ viewport: { width, height: 850 } });
  p.setDefaultTimeout(12000);
  await p.goto(url + "/app");
  await p.locator("[name=name]").selectOption(name);
  await button(p, "Sign in");
  await see(p, "Park casebook");
  await p
    .context()
    .tracing.start({ snapshots: false, screenshots: false, sources: false });
  return p;
}
export async function shot(p: Page, file: string) {
  await p.evaluate(() => window.scrollTo(0, 0));
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "Horizontal overflow " + file,
  );
  await p.screenshot({
    path: "evidence/" + file + ".png",
    fullPage: true,
    mask: [p.locator("[data-testid=code]")],
  });
}
