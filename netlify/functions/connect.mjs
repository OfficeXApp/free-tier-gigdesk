// POST /api/connect { app, consent } -> { url } where the user signs in to the app.
// Makes a one-time OfficeX invitation with the owner's key and accepts it for the user.
import { handle, body, requireSession, APPS, OFFICEX, officex, ownerConnections, flockposter, getUser, saveUser, limit, emailKey, MAX_CONNECTIONS, withStatus, HttpError } from "../lib/core.mjs";

const REUSE_MS = 10 * 60_000;

export default handle(async (req) => {
  const email = requireSession(req);
  const { app, consent } = await body(req);
  if (consent !== true) throw new HttpError(400, "consent_required", "Tick the box to agree first.");
  const a = APPS.find((x) => x.id === app);
  if (!a) throw new HttpError(400, "bad_app", "Unknown app.");
  const user = await getUser(email);

  // "Open again": the user lost the sign-in tab. Reuse the same sign-in link for a short time,
  // so a lost tab does not make (and pay for) a second OfficeX connection.
  const last = [...user.connections].reverse().find((c) => c.app === a.id);
  if (last?.url && Date.now() - Date.parse(last.at) < REUSE_MS) {
    const [status] = last.connection_id ? withStatus({ connections: [last] }, await ownerConnections()).map((c) => c.status) : ["opened"];
    if (status === "waiting" || status === "opened") return { url: last.url, reused: true };
  }

  if (user.connections.length >= MAX_CONNECTIONS()) throw new HttpError(429, "too_many", "You reached the maximum number of connections. Click Finish Setup.");
  await limit(`connect:${emailKey(email)}`, 6, 600_000, "Too many tries. Wait 10 minutes and try again.");

  const payload = { toolkit: a.toolkit, confirm: true };
  if (a.platform) {
    const flock = flockposter(await ownerConnections());
    if (!flock) throw new HttpError(409, "not_available", `${a.name} is not available yet.`);
    Object.assign(payload, { platform: a.platform, connection_id: flock.id });
  }
  const link = await officex("POST", "/api/v1/connection-links", payload);
  const token = new URL(link.url).hash.slice(1);
  const res = await fetch(`${OFFICEX()}/api/public/connection-links/redeem`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token, consent: true }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.url) {
    console.error("redeem", res.status, JSON.stringify(data).slice(0, 300));
    throw new HttpError(502, "link_failed", data.message || "Could not start the sign-in. Try again.");
  }
  user.connections.push({ app: a.id, name: a.name, connection_id: link.connection_id || null, url: data.url, at: new Date().toISOString() });
  await saveUser(user);
  console.log("connect", JSON.stringify({ app: a.id }));
  return { url: data.url };
});

export const config = { path: "/api/connect", method: "POST" };
