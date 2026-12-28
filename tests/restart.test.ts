import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import assert from "node:assert/strict";
import { test } from "node:test";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { pair } from "./fixture.ts";

// The app sees a synthetic TLS origin. Loopback simulates the private proxy connection.
test("production entry point, individual account CLI and persistent session across an application restart", async () => {
  const repl = await MongoMemoryReplSet.create({
    binary: { version: process.env.MONGOMS_VERSION || "7.0.24" },
    replSet: {
      count: 1,
      storageEngine: "wiredTiger",
      args: [
        "--wiredTigerCacheSizeGB",
        "0.25",
        ...(process.platform === "win32" ? [] : ["--nounixsocket"]),
      ],
    },
  });
  const sock = createServer().listen(0, "127.0.0.1");
  await once(sock, "listening");
  const addr = sock.address();
  if (!addr || typeof addr === "string") throw Error();
  sock.close();
  await once(sock, "close");
  const port = addr.port,
    base = "http://127.0.0.1:" + port;
  const env = {
    ...process.env,
    MONGO_URI: repl.getUri("saafrahe_restart"),
    ORIGIN: "https://practice.example",
    HOST: "127.0.0.1",
    PORT: String(port),
    NODE_ENV: "production",
    TRUST_PROXY: "loopback",
  };
  let app: ChildProcessWithoutNullStreams | undefined;
  async function stop() {
    if (app && app.exitCode === null && !app.signalCode) {
      const pending = once(app, "exit");
      app.kill("SIGTERM");
      await pending;
    }
  }
  async function run() {
    app = spawn(process.execPath, ["src/start.ts"], { env });
    for (let i = 0; i < 70; i++) {
      if (app.exitCode !== null) throw Error("Server exited too early");
      try {
        if ((await fetch(base + "/health")).ok) return;
      } catch {}
      await delay(100);
    }
    throw Error("Server did not start");
  }
  try {
    const cli = spawn(
      process.execPath,
      ["src/account.ts", "new", "lead", "coordinator"],
      { env },
    );
    let stdout = "";
    cli.stdout.on("data", (b) => (stdout += b));
    assert.equal((await once(cli, "exit"))[0], 0);
    const password = stdout.trim().split(" ").at(-1);
    await run();
    const headers = {
      "X-SaafRahe": "1",
      Origin: env.ORIGIN,
      "Content-Type": "application/json",
      "Idempotency-Key": randomUUID(),
    };
    const login = await fetch(base + "/api/login", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "lead", password }),
    });
    assert.equal(login.status, 200);
    const cookie = login.headers.get("set-cookie")!;
    assert.match(cookie, /^__Host-sr=/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /Secure/);
    const session = { ...headers, Cookie: cookie.split(";")[0] };
    assert.equal(
      (
        await fetch(base + "/api/actions", {
          method: "POST",
          headers: session,
          body: JSON.stringify(pair),
        })
      ).status,
      200,
    );
    await stop();
    await run();
    const res = await fetch(base + "/api/sites", { headers: session });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /Park gate/);
  } finally {
    await stop();
    await repl.stop();
  }
});
