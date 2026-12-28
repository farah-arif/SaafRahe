import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { createServer } from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { Store } from "../src/store.ts";
import { server } from "../src/http.ts";
import { roles, type Actor } from "../src/model.ts";
import { hash } from "../src/auth.ts";
import { execute } from "../src/actions.ts";
export const resident: Actor = { name: "neighbour", role: "resident" },
  auditor: Actor = { name: "inspector", role: "auditor" },
  coordinator: Actor = { name: "organizer", role: "coordinator" },
  worker: Actor = { name: "collector", role: "worker" };
export const people = [resident, coordinator, worker, auditor];
export const password = "fixture-for-automated-tests";
export const pair = {
  action: "site",
  name: "Park gate",
  nearby: "Next street",
  area: "Test town",
  schedule: "09:00–10:00",
  point: { lat: 24.91, lon: 67.04 },
} as const;
export const report = {
  action: "observe",
  main: "waste",
  near: "unknown",
  channel: "app",
  hazard: false,
} as const;
export async function fixture() {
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
  const db = new Store(repl.getUri("saafrahe_test"));
  await db.init();
  const ph = await hash(password);
  await db.users.insertMany(
    people.map((a) => ({ ...a, _id: a.name, disabled: false, hash: ph })),
  );
  const { site } = await execute(db, coordinator, pair, randomUUID());
  const http = createServer().listen(0, "127.0.0.1");
  await once(http, "listening");
  const address = http.address();
  if (!address || typeof address === "string") throw Error();
  const origin = "http://127.0.0.1:" + address.port;
  http.on("request", server(db, origin, "loopback"));
  const send = (
    path: string,
    body?: unknown,
    cookie = "",
    ip = "192.0.2.1",
    key = randomUUID(),
    from = origin,
  ) =>
    fetch(origin + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        Origin: from,
        "X-SaafRahe": "1",
        "Content-Type": "application/json",
        "X-Forwarded-For": ip,
        "Idempotency-Key": key,
        Cookie: cookie,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  async function login(u: Actor, ip?: string) {
    const r = await send("login", { name: u.name, password }, "", ip);
    if (!r.ok) throw Error("Login failed " + r.status);
    return r.headers.get("set-cookie")!.split(";")[0];
  }
  const close = async () => {
    http.close();
    http.closeAllConnections();
    await db.client.close();
    await repl.stop();
  };
  if (people.length !== roles.length) throw Error("Check role coverage");
  return { db, site, origin, close, send, login };
}
