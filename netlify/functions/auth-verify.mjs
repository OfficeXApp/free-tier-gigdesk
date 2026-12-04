// POST /api/auth/verify { email, code } -> { session }
import { handle, body, normalEmail, store, emailKey, codeHash, sameHash, newSession, getUser, saveUser, HttpError } from "../lib/core.mjs";

const MAX_ATTEMPTS = 5;

export default handle(async (req) => {
  const input = await body(req);
  const email = normalEmail(input.email);
  const code = String(input.code || "").replace(/\D/g, "");
  const otp = store("otp");
  const key = emailKey(email);
  const item = await otp.get(key, { type: "json" });
  const gone = () => new HttpError(400, "code_expired", "This code expired. Ask for a new code.");
  if (!item || item.expires_at < Date.now()) throw gone();
  if (item.attempts >= MAX_ATTEMPTS) { await otp.delete(key); throw gone(); }
  if (code.length !== 6 || !sameHash(codeHash(email, code), item.hash)) {
    await otp.setJSON(key, { ...item, attempts: item.attempts + 1 });
    const left = MAX_ATTEMPTS - item.attempts - 1;
    throw new HttpError(400, "bad_code", left > 0 ? `The code is not correct. ${left} tries left.` : "The code is not correct. Ask for a new code.");
  }
  await otp.delete(key);
  const user = await getUser(email);
  user.verified_at = new Date().toISOString();
  await saveUser(user);
  return { session: newSession(email), email };
});

export const config = { path: "/api/auth/verify", method: "POST" };
