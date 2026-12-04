/**
 * Shared server code for the Netlify Functions. Every key comes from the
 * environment (see .env.example), so a fork brings its own keys.
 */
import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";

// ---------- config ----------

export const env = (name, fallback = "") => (process.env[name] || fallback).trim();
export const OFFICEX = () => env("OFFICEX_BASE_URL", "https://officex.app").replace(/\/+$/, "");
// PROGRAM_NAME, not SITE_NAME: Netlify reserves SITE_NAME (it is the site's slug) and refuses to set it.
export const SITE_NAME = () => env("PROGRAM_NAME", "Affiliate Program");
const SECRET = () => {
  const s = env("SESSION_SECRET");
  if (s.length < 32) throw new HttpError(503, "not_ready", "Setup is not finished: SESSION_SECRET is missing.");
  return s;
};
export const MAX_CONNECTIONS = () => Number(env("MAX_CONNECTIONS_PER_USER", "8")) || 8;

/** Which setup values are present. Values never leave the server. */
export const setup = () => ({
  officex: env("OFFICEX_API_KEY").startsWith("ox_live_"),
  resend: Boolean(env("RESEND_API_KEY") && env("RESEND_FROM")) || devMode(),
  admin: Boolean(env("ADMIN_EMAIL")),
  session: env("SESSION_SECRET").length >= 32,
});

/**
 * The buttons. `toolkit` is the OfficeX app slug. `platform` marks a social
 * channel that goes through the owner's FlockPoster connection in OfficeX.
 */
export const APPS = [
  { id: "gmail", name: "Gmail", group: "email", toolkit: "gmail", logo: "gmail" },
  { id: "outlook", name: "Outlook", group: "email", toolkit: "outlook", logo: "outlook" },
  { id: "zohomail", name: "Zoho Mail", group: "email", toolkit: "zoho_mail", logo: "zoho_mail" },
  { id: "facebook", name: "Facebook Page", group: "social", toolkit: "flockposter", platform: "facebook", logo: "facebook" },
  { id: "instagram", name: "Instagram", group: "social", toolkit: "flockposter", platform: "instagram", logo: "instagram" },
  { id: "tiktok", name: "TikTok", group: "social", toolkit: "flockposter", platform: "tiktok", logo: "tiktok" },
  { id: "x", name: "X (Twitter)", group: "social", toolkit: "flockposter", platform: "x", logo: "twitter" },
  { id: "linkedin", name: "LinkedIn", group: "social", toolkit: "linkedin", logo: "linkedin" },
];

// ---------- HTTP ----------

export class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

export const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" },
});

/** Wrap a handler: errors become JSON, unknown errors are logged and hidden. */
export const handle = (fn) => async (req, context) => {
  try {
    return json(200, await fn(req, context));
  } catch (error) {
    if (error instanceof HttpError) return json(error.status, { error: error.code, message: error.message });
    console.error(error);
    return json(500, { error: "server_error", message: "Something went wrong. Try again." });
  }
};

export async function body(req) {
  try { return await req.json(); } catch { throw new HttpError(400, "bad_json", "Bad request."); }
}

export const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------- storage (Netlify Blobs) ----------

export const store = (name) => getStore({ name, consistency: "strong" });
export const sha = (s) => createHash("sha256").update(s).digest("hex");
export const emailKey = (email) => sha(email);

export function normalEmail(raw) {
  const email = String(raw || "").trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new HttpError(400, "bad_email", "Type a valid email address.");
  return email;
}

/** Count events in a sliding window. Throws 429 when `max` is reached. */
export async function limit(key, max, windowMs, message) {
  const s = store("limits");
  const now = Date.now();
  const hits = ((await s.get(key, { type: "json" })) || []).filter((t) => now - t < windowMs);
  if (hits.length >= max) throw new HttpError(429, "rate_limited", message);
  hits.push(now);
  await s.setJSON(key, hits);
}

// ---------- OTP codes ----------

export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
export const codeHash = (email, code) => createHmac("sha256", SECRET()).update(`otp:${email}:${code}`).digest("hex");
export const sameHash = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// ---------- sessions (signed tokens, no store needed) ----------

const SESSION_DAYS = 7;
const b64 = (s) => Buffer.from(s).toString("base64url");
const sign = (payload) => createHmac("sha256", SECRET()).update(`session:${payload}`).digest("base64url");

export function newSession(email) {
  const payload = b64(JSON.stringify({ email, exp: Date.now() + SESSION_DAYS * 86400_000 }));
  return `${payload}.${sign(payload)}`;
}

export function requireSession(req) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const [payload, mac] = token.split(".");
  const out = () => new HttpError(401, "signed_out", "Your session ended. Sign in again with your email.");
  if (!payload || !mac || !sameHash(sign(payload), mac)) throw out();
  let data;
  try { data = JSON.parse(Buffer.from(payload, "base64url").toString()); } catch { throw out(); }
  if (!data.email || data.exp < Date.now()) throw out();
  return data.email;
}

// ---------- users ----------

export async function getUser(email) {
  return (await store("users").get(emailKey(email), { type: "json" })) || { email, created_at: new Date().toISOString(), connections: [] };
}
export const saveUser = (user) => store("users").setJSON(emailKey(user.email), user);

// ---------- OfficeX ----------

export async function officex(method, path, payload) {
  const key = env("OFFICEX_API_KEY");
  if (!key.startsWith("ox_live_")) throw new HttpError(503, "not_ready", "This page is not connected to an OfficeX account yet.");
  const res = await fetch(`${OFFICEX()}${path}`, {
    method,
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: payload ? JSON.stringify(payload) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = data.error || data;
    console.error("officex", method, path, res.status, JSON.stringify(err).slice(0, 300));
    throw new HttpError(res.status >= 500 ? 502 : res.status === 402 ? 402 : 400, err.code || err.error || "officex_error",
      err.message || "The connection service did not answer. Try again in a minute.");
  }
  return data.data ?? data;
}

/** All connections in the owner's OfficeX account. */
export async function ownerConnections() {
  const { connections = [] } = await officex("GET", "/api/v1/connections");
  return connections;
}

/** The owner's active FlockPoster connection, or null. Social buttons need it. */
export const flockposter = (connections) => connections.find((c) => c.toolkit === "flockposter" && c.status === "ACTIVE") || null;

/** The last try for each app, without the sign-in link. */
export function latest(list) {
  const byApp = new Map();
  for (const { url, ...c } of list) { byApp.delete(c.app); byApp.set(c.app, c); }
  return [...byApp.values()];
}

/** Add a live status to each of a user's connections. */
export function withStatus(user, connections) {
  const byId = new Map(connections.map((c) => [c.id, c.status]));
  return user.connections.map((c) => {
    if (!c.connection_id) return { ...c, status: "opened" }; // social channels live in FlockPoster
    const s = byId.get(c.connection_id);
    return { ...c, status: s === "ACTIVE" ? "connected" : s === "INITIATED" ? "waiting" : s ? "failed" : "waiting" };
  });
}

// ---------- email (Resend) ----------

/** True only under `netlify dev` on your own computer. */
export const devMode = () => process.env.NETLIFY_DEV === "true" && !env("RESEND_API_KEY");

export async function sendEmail({ to, subject, html, text }) {
  const key = env("RESEND_API_KEY");
  const from = env("RESEND_FROM");
  if (!key || !from) {
    // Local test only (`netlify dev` with no Resend keys): log the email instead of sending it.
    if (devMode()) { console.log(`[dev email] to=${to} subject=${subject}\n${text}`); return { dev: true }; }
    throw new HttpError(503, "not_ready", "Setup is not finished: RESEND_API_KEY and RESEND_FROM are missing.");
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html, text }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    console.error("resend", res.status, (await res.text()).slice(0, 300));
    throw new HttpError(502, "email_failed", "We could not send the email. Try again in a minute.");
  }
}
