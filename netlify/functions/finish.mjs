// POST /api/finish -> sends one summary email to ADMIN_EMAIL, returns { redirect }.
import { handle, requireSession, getUser, saveUser, ownerConnections, withStatus, latest, sendEmail, escape, env, SITE_NAME } from "../lib/core.mjs";

const LABEL = { connected: "Connected", waiting: "Sign-in not finished", failed: "Failed", opened: "Sign-in opened (check FlockPoster)" };

export default handle(async (req) => {
  const email = requireSession(req);
  const user = await getUser(email);
  let connections = latest(user.connections.map((c) => ({ ...c, status: c.connection_id ? "waiting" : "opened" })));
  try { if (user.connections.length) connections = latest(withStatus(user, await ownerConnections())); } catch { /* send the last known state */ }

  // One summary per change: a second click with nothing new sends no second email.
  const signature = JSON.stringify(connections.map((c) => [c.app, c.at, c.status]));
  const admin = env("ADMIN_EMAIL");
  if (admin && signature !== user.summary_signature) {
    const site = SITE_NAME();
    const rows = connections.length
      ? connections.map((c) => `<tr><td style="padding:6px 12px 6px 0">${escape(c.name)}</td><td style="padding:6px 12px 6px 0">${LABEL[c.status]}</td><td style="padding:6px 0;color:#5d6272">${escape(c.at.replace("T", " ").slice(0, 16))} UTC</td></tr>`).join("")
      : `<tr><td>No apps connected.</td></tr>`;
    const lines = connections.map((c) => `- ${c.name}: ${LABEL[c.status]} (${c.at})`).join("\n") || "- No apps connected.";
    try {
      await sendEmail({
        to: admin,
        subject: `${site}: ${email} finished setup (${connections.filter((c) => c.status === "connected").length}/${connections.length} connected)`,
        text: `${email} finished setup on ${site}.\n\n${lines}\n\nSee the connections in your OfficeX account: ${env("OFFICEX_BASE_URL", "https://officex.app")}/connected`,
        html: `<div style="font-family:system-ui,sans-serif;font-size:15px;color:#14161f">
<p><b>${escape(email)}</b> finished setup on ${escape(site)}.</p>
<table style="border-collapse:collapse">${rows}</table>
<p style="color:#5d6272">See the connections in your OfficeX account.</p></div>`,
      });
      user.summary_signature = signature;
    } catch (e) { console.error("summary email", e.message); } // never block the user's redirect
  }
  user.finished_at = new Date().toISOString();
  await saveUser(user);
  return { redirect: env("FINISH_REDIRECT_URL", "/done/") };
});

export const config = { path: "/api/finish", method: "POST" };
