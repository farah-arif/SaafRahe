import { Store } from "./store.ts";
import { provision } from "./auth.ts";
if (!process.env.MONGO_URI) throw Error("Set MONGO_URI");
const s = new Store(process.env.MONGO_URI);
try {
  await s.init();
  const [action, name, role] = process.argv.slice(2);
  const password = await provision(s, action, name, role);
  console.log(
    password
      ? "Give this password to the account holder privately. " + password
      : "Account disabled.",
  );
} finally {
  await s.client.close();
}
