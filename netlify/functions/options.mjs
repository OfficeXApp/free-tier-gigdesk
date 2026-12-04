// GET /api/options -> which buttons are on. Public: no session needed.
import { handle, APPS, OFFICEX, setup, ownerConnections, flockposter } from "../lib/core.mjs";

let cache = { at: 0, flock: false };

export default handle(async () => {
  const ready = setup();
  let message = "";
  if (!ready.session || !ready.resend) message = "Setup is not finished. The page owner must add the email keys.";
  else if (!ready.officex) message = "Setup is not finished. The page owner must add the OfficeX key.";
  let flock = false;
  if (ready.officex) {
    try {
      if (Date.now() - cache.at > 60_000) cache = { at: Date.now(), flock: Boolean(flockposter(await ownerConnections())) };
      flock = cache.flock;
    } catch (e) { message = e.message; }
  }
  const off = !ready.officex || Boolean(message);
  return {
    ready: !message,
    message,
    apps: APPS.map((a) => {
      const reason = off ? "Not available" : a.platform && !flock ? "Not available yet" : "";
      return { id: a.id, name: a.name, group: a.group, logo: `${OFFICEX()}/api/public/logo/${a.logo}`, enabled: !reason, reason };
    }),
  };
});

export const config = { path: "/api/options", method: "GET" };
