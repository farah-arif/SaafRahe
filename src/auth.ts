import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { Store } from "./store.ts";
import { roles, accountName } from "./model.ts";
import { z } from "zod";
export const secret = () => randomBytes(32).toString("base64url");
export const digest = (v: string) =>
  createHash("sha256").update(v).digest("hex");
function derive(pw: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      pw,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 ** 2 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
}
export async function hash(pw: string) {
  const salt = secret();
  return salt + ":" + (await derive(pw, salt)).toString("hex");
}
export async function match(pw: string, stored: string | undefined) {
  const [salt, key] = (stored ?? "missing:" + "00".repeat(64)).split(":");
  const same = timingSafeEqual(await derive(pw, salt), Buffer.from(key, "hex"));
  return !!stored && same;
}
export async function provision(
  s: Store,
  action: string,
  input: string,
  kind?: string,
) {
  const name = accountName.parse(input);
  if (action === "new") {
    const role = z.enum(roles).parse(kind),
      pw = secret().slice(0, 22);
    await s.users.insertOne({
      _id: name,
      name,
      role,
      hash: await hash(pw),
      disabled: false,
    });
    return pw;
  }
  if (!["disable", "rotate"].includes(action))
    throw Error("Use new, disable or rotate");
  const pw = action === "rotate" ? secret().slice(0, 22) : undefined;
  const fields = pw
    ? { hash: await hash(pw), disabled: false }
    : { disabled: true };
  if (!(await s.users.updateOne({ _id: name }, { $set: fields })).matchedCount)
    throw Error("Unknown account");
  await s.sessions.deleteMany({ account: name });
  return pw;
}
