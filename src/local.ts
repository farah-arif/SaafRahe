// Native MongoDB, dedicated local rehearsal only. Never target the user's existing service.
import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { MongoClient } from "mongodb";
import { setTimeout as sleep } from "node:timers/promises";
import { Store } from "./store.ts";
import { server } from "./http.ts";
import { provision } from "./auth.ts";
import { roles } from "./model.ts";
import { execute } from "./actions.ts";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { once } from "node:events";
if (process.env.NODE_ENV === "production") throw Error("For practice only");
const root = join(
  process.env.ProgramFiles ?? "C:\\Program Files",
  "MongoDB",
  "Server",
);
const win =
  process.platform === "win32" && existsSync(root)
    ? readdirSync(root)
        .sort()
        .reverse()
        .map((v) => join(root, v, "bin", "mongod.exe"))
        .find((p) => existsSync(p))
    : undefined;
const exe = process.env.MONGOD_PATH || win || "mongod";
if (spawnSync(exe, ["--version"]).status !== 0)
  throw Error(
    "Install MongoDB Community Server or point MONGOD_PATH to mongod.",
  );
const dir = resolve(".data/practice"),
  port = 27953,
  url = "mongodb://127.0.0.1:" + port,
  host = "127.0.0.1";
for (const n of [port, 3050]) {
  const socket = createServer().listen(n, host);
  await once(socket, "listening");
  socket.close();
}
mkdirSync(dir, { recursive: true, mode: 0o700 });
const child = spawn(
  exe,
  [
    "--replSet",
    "srLocal",
    "--dbpath",
    dir,
    "--port",
    String(port),
    "--bind_ip",
    host,
    "--wiredTigerCacheSizeGB",
    "0.25",
    "--logpath",
    resolve(".data/mongodb.log"),
    "--logappend",
    ...(win ? [] : process.platform === "win32" ? [] : ["--nounixsocket"]),
  ],
  { stdio: "ignore", windowsHide: true },
);
const db = new Store(url + "/saafrahe_practice?replicaSet=srLocal");
const direct = new MongoClient(url + "/?directConnection=true", {
  serverSelectionTimeoutMS: 12000,
});
let closing = false,
  verified = false;
async function stop() {
  if (closing) return;
  closing = true;
  await db.client.close();
  try {
    if (verified && child.exitCode === null)
      await direct
        .db("admin")
        .command({ shutdown: 1, force: true, timeoutSecs: 1 });
  } catch {
    /* Mongo closes its socket on shutdown. */
  }
  await direct.close();
  if (child.exitCode === null)
    await Promise.race([once(child, "exit"), sleep(3000)]);
  if (child.exitCode === null) child.kill();
}
try {
  await direct.connect();
  if (child.exitCode !== null)
    throw Error("Local server stopped. Check .data/mongodb.log.");
  const admin = direct.db("admin");
  const opt = await admin.command({ getCmdLineOpts: 1 });
  if (resolve(opt.parsed.storage.dbPath) !== dir) {
    await direct.close();
    child.kill();
    process.exit(1);
  }
  verified = true;
  const hello = await admin.command({ hello: 1 });
  if (!hello.setName)
    await admin.command({
      replSetInitiate: {
        _id: "srLocal",
        members: [{ _id: 0, host: host + ":" + port }],
      },
    });
  for (
    let i = 0;
    i < 60 && !(await admin.command({ hello: 1 })).isWritablePrimary;
    i++
  )
    await sleep(250);
  await db.init();
  const file = resolve(".data/practice-passwords.txt");
  for (const role of roles) {
    if (await db.users.findOne({ _id: role })) continue;
    const pw = await provision(db, "new", role, role);
    writeFileSync(file, role + "   " + pw + "\n", { mode: 0o600, flag: "a" });
  }
  if (!(await db.sites.countDocuments()))
    for (const [name, nearby] of [
      ["Park gate", "East lane"],
      ["Market corner", "Bus stop"],
      ["School wall", "Back street"],
    ]) {
      await execute(
        db,
        { name: "coordinator", role: "coordinator" },
        {
          action: "site",
          name,
          nearby,
          area: "Practice only",
          schedule: "08:00–09:00",
        },
        randomUUID(),
      );
    }
  const origin = "http://127.0.0.1:3050";
  const app = server(db, origin).listen(3050, host, () =>
    console.log(
      "Fictional data only. Local passwords stored under .data.\n" +
        readFileSync(file, "utf8") +
        "\n" +
        origin,
    ),
  );
  for (const sig of ["SIGINT", "SIGTERM"])
    process.once(sig, () => {
      app.close();
      void stop();
    });
  child.once("exit", () => {
    if (!closing) {
      app.close();
      void db.client.close();
      void direct.close();
    }
  });
} catch (e) {
  await stop();
  throw e;
}
