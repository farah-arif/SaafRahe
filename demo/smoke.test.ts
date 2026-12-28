import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { server } from "./server.ts";
import { run, login, button, see, shot } from "./browser.ts";
test("production HTML and browser smoke with both indexing modes", () =>
  run(async (url, browser) => {
    for (const flag of [false, true]) {
      const app = server("https://demo.example", flag);
      for (const path of ["/", "/how-it-works"]) {
        const r = await request(app).get(path).expect(200);
        assert.equal((r.text.match(/<h1>/g) || []).length, 1);
        assert.ok(
          r.text.includes('canonical" href="https://demo.example' + path + '"'),
        );
        assert.match(r.text, /og:description/);
        assert.match(r.text, /<title>[^<]*SaafRahe<\/title>/);
        assert.match(r.text, /og:title" content="[^"]*SaafRahe/);
        assert.match(r.text, flag ? /content="index,follow"/ : /noindex/);
      }
      assert.equal(
        ((await request(app).get("/sitemap.xml")).text.match(/<loc>/g) || [])
          .length,
        flag ? 2 : 0,
      );
      assert.equal(
        (await request(app).get("/robots.txt")).text.includes("Sitemap:"),
        flag,
      );
      for (const hidden of ["/report", "/check", "/api/session", "/app"])
        await request(app)
          .get(hidden)
          .expect("X-Robots-Tag", /noindex/)
          .expect("Cache-Control", /no-store/);
      for (const nonstandard of ["/APP", "/app/", "/how-it-works/"])
        await request(app)
          .get(nonstandard)
          .expect(404)
          .expect("X-Robots-Tag", /noindex/);
      const html = (await request(app).get("/how-it-works")).text;
      assert.match(html, /90-day/);
      assert.doesNotMatch(html, /ParkDemo26|HR200|QP-10[1-9]/);
    }
    for (const path of [
      "/health",
      "/assets/app.js",
      "/assets/style.css",
      "/assets/park.svg",
    ])
      assert.equal((await fetch(url + path)).status, 200);
    assert.equal((await fetch(url + "/missing")).status, 404);
    const p = await login(browser, url, "sana");
    await button(p, "Save report");
    await see(p, "QP-101 · Reported");
    await button(p, "Sign out");
    await see(p, "Demo password");
    assert.equal((await p.request.get(url + "/api/view")).status(), 401);
    await p.goto(url);
    await shot(p, "home");
  }));
