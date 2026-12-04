# Affiliate join page (free tier)

A small website for an affiliate program. It runs on the **Netlify free plan**.

- **`/`** is a homepage about your program, or a redirect to your main website.
- **`/join/`** signs the user in with an email code. The user then connects their Gmail, Outlook,
  Zoho Mail, LinkedIn, Facebook Page, Instagram, TikTok or X account to **your OfficeX workspace**.
- **Finish Setup** sends you (the admin) one summary email and takes the user to a final page.

Fork it and bring your own keys. The page keeps no passwords and no app tokens.

## How it works

1. The user types an email. [Resend](https://resend.com) sends a 6-digit code.
2. The user types the code and gets a session.
3. The user clicks an app. The page makes a one-time invitation in your
   [OfficeX](https://officex.app) workspace and opens the app's official sign-in page in a new tab.
4. When the user comes back, the page shows the status of each connection.
5. **Finish Setup** emails a summary to `ADMIN_EMAIL` and redirects to `FINISH_REDIRECT_URL`
   (default: the built-in `/done/` page).

Facebook Page, Instagram, TikTok and X go through [FlockPoster](https://flockposter.com). These
buttons are off until your OfficeX account has an active FlockPoster connection.

The full guide for people and AI agents is in [`public/skill.md`](public/skill.md). The page also serves it at `/skill.md`.

## Quick start

You need Node.js 20 or later.

```bash
npm install
cp .env.example .env
npm run secret          # copy the output into SESSION_SECRET in .env
npm run dev             # http://localhost:8888/join/
```

- With no Resend key, **local test mode** shows the code on the page. No email is sent.
- Open **http://localhost:8888/preview/** to see every UI state with sample data.

## Settings (`.env`)

| Name | Required | What |
|---|---|---|
| `SESSION_SECRET` | yes | 32+ random characters (`npm run secret`) |
| `RESEND_API_KEY` | yes | Your Resend API key |
| `RESEND_FROM` | yes | Sender on a domain that you verified in Resend, for example `Join <join@yourdomain.com>` |
| `ADMIN_EMAIL` | yes | Gets the summary email |
| `OFFICEX_API_KEY` | yes | Your OfficeX agent key (`ox_live_…`), from officex.app → Settings |
| `OFFICEX_BASE_URL` | no | Default `https://officex.app` |
| `FINISH_REDIRECT_URL` | no | Where Finish Setup goes. Default `/done/` |
| `HOMEPAGE_REDIRECT_URL` | no | Send `/` to your main website |
| `PROGRAM_NAME` | no | The name in emails. (Not `SITE_NAME`: Netlify reserves that name.) |
| `MAX_CONNECTIONS_PER_USER` | no | Default 8. Protects your OfficeX credits |

## Deploy to Netlify

```bash
npx netlify login
npx netlify init        # make a new site from this folder
npm run deploy
```

1. In Netlify, open Site configuration → Environment variables. Add the values from your `.env`.
2. Optional: add a custom domain in Netlify. Then make a CNAME record at your DNS host to your `*.netlify.app` name.

## Costs

| Service | Free plan | Use |
|---|---|---|
| Netlify | 300 credits each month | Each sign-up uses a very small part of one credit. Each production deploy uses 15 credits. |
| Resend | 100 emails each day, 3,000 each month | 1 email for each code, 1 for each Finish Setup |
| OfficeX | Not free | Each OAuth connection uses one OfficeX connection (an included one, or 30 credits) |

## Project layout

```
public/                   static pages
  index.html              homepage
  join/                   email → code → connect → Finish Setup
  done/                   final page ("You're all set")
  preview/                gallery of UI states (localhost only)
  skill.md                guide for people and AI agents
netlify/
  functions/              API: auth-start, auth-verify, options, me, connect, finish
  lib/core.mjs            config, sessions, Netlify Blobs, OfficeX and Resend calls
  edge-functions/home.mjs optional homepage redirect
netlify.toml              Netlify settings and headers
.env.example              all settings, with notes
```

## Security

- Codes: 10-minute expiry, 5 tries, and rate limits for each email and network.
- Only an HMAC hash of the code is stored. Sessions are signed tokens.
- Your OfficeX and Resend keys stay on the server and never go to the browser.
- The user must tick a consent box before each connection.
