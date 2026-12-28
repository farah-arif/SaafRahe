import { server } from "./http.ts";
import { Store } from "./store.ts";
const { MONGO_URI, ORIGIN, TRUST_PROXY, HOST, PORT, NODE_ENV } = process.env;
if (!MONGO_URI || !ORIGIN) throw Error("Set MONGO_URI and ORIGIN");
if (NODE_ENV === "production" && !ORIGIN.startsWith("https://"))
  throw Error("Use HTTPS in production.");
if (!ORIGIN.startsWith("https://") && HOST && HOST !== "127.0.0.1")
  throw Error("Development is loopback only.");
const db = new Store(MONGO_URI);
await db.init();
const http = server(db, ORIGIN, TRUST_PROXY).listen(
  Number(PORT || 3000),
  HOST || "127.0.0.1",
  () => console.log("SaafRahe " + ORIGIN),
);
for (const sig of ["SIGINT", "SIGTERM"])
  process.once(sig, () => http.close(() => void db.client.close()));
