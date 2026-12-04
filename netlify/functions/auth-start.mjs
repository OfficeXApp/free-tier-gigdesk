// POST /api/auth/start { email } -> sends a 6-digit code with Resend.
import { handle, body, normalEmail, limit, store, emailKey, newCode, codeHash, sendEmail, escape, SITE_NAME } from "../lib/core.mjs";

const TTL_MS = 10 * 60_000;

export default handle(async (req, context) => {
  const email = normalEmail((await body(req)).email);
  await limit(`ip:${context.ip || "unknown"}`, 20, 3600_000, "Too many codes from this network. Try again in one hour.");
  await limit(`start:${emailKey(email)}`, 5, 3600_000, "Too many codes for this email. Try again in one hour.");
  const code = newCode();
  await store("otp").setJSON(emailKey(email), { hash: codeHash(email, code), expires_at: Date.now() + TTL_MS, attempts: 0 });
  const site = SITE_NAME();
  const sent = await sendEmail({
    to: email,
    subject: `${code} is your ${site} code`,
    text: `Your ${site} sign-in code is ${code}. It expires in 10 minutes. If you did not ask for this code, ignore this email.`,
    html: `<div style="font-family:system-ui,sans-serif;font-size:16px;color:#14161f">
<p>Your ${escape(site)} sign-in code:</p>
<p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:16px 0">${code}</p>
<p style="color:#5d6272">The code expires in 10 minutes. If you did not ask for this code, ignore this email.</p></div>`,
  });
  return { sent: true, expires_in: TTL_MS / 1000, ...(sent?.dev ? { dev_code: code } : {}) };
});

export const config = { path: "/api/auth/start", method: "POST" };
