// GET /api/me -> the signed-in user and the live status of each connection.
import { handle, requireSession, getUser, ownerConnections, withStatus, latest } from "../lib/core.mjs";

export default handle(async (req) => {
  const email = requireSession(req);
  const user = await getUser(email);
  let connections = latest(user.connections.map((c) => ({ ...c, status: c.connection_id ? "waiting" : "opened" })));
  if (user.connections.length) {
    try { connections = latest(withStatus(user, await ownerConnections())); } catch { /* show the last known state */ }
  }
  return { email, connections, finished_at: user.finished_at || null };
});

export const config = { path: "/api/me", method: "GET" };
