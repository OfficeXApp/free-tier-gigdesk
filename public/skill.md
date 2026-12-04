---
name: affiliate-join-page
description: Explains how this affiliate join page works, for people and AI agents. Use when you need to know what happens on /join, which API routes the page has, how to set up or fork the page with your own keys (Resend, OfficeX, FlockPoster, Netlify), or what a user, an admin or an owner sees.
version: 1.0.0
---

# Affiliate join page

This page lets a new affiliate join a program in about one minute:

1. The affiliate signs in with an email and a 6-digit code.
2. The affiliate connects their own email and social accounts to the **owner's OfficeX
   workspace** (officex.app). The owner's AI agents can then use those accounts.
3. The affiliate clicks **Finish Setup**. The admin gets one summary email. The affiliate goes
   to the final destination page.

The page is standalone and you can fork it. Each fork brings its own keys. It runs on the
Netlify free plan (static pages, Netlify Functions, Netlify Blobs).

## Pages

| Path | What the user sees |
|---|---|
| `/` | A demo homepage about the affiliate program. If `HOMEPAGE_REDIRECT_URL` is set, `/` redirects there. |
| `/join/` | Step 1: email. Step 2: the 6-digit code. Step 3: the connect buttons, a consent box and **Finish Setup**. |
| `/done/` | The default final destination: "You're all set", the list of connected accounts and the next steps. |
| `/skill.md` | This file. |
| `/preview/` | A gallery of every UI state with sample data. It works only on `localhost`. |

## The flow

```
email ──▶ POST /api/auth/start ──▶ Resend sends the code (expires in 10 min, 5 tries)
code  ──▶ POST /api/auth/verify ─▶ a signed session token (7 days) in localStorage
apps  ──▶ GET  /api/options ─────▶ which buttons are on
click ──▶ POST /api/connect ─────▶ OfficeX makes a one-time invite and the page accepts it
          └▶ the app's own sign-in page opens in a new tab
back  ──▶ GET  /api/me ──────────▶ status of each connection (from OfficeX)
finish ─▶ POST /api/finish ──────▶ one summary email to ADMIN_EMAIL, then redirect to FINISH_REDIRECT_URL
```

### The connect buttons

| Button | How it connects | Needs |
|---|---|---|
| Gmail, Outlook, Zoho Mail, LinkedIn | OfficeX OAuth (the app's official sign-in page) | `OFFICEX_API_KEY` |
| Facebook Page, Instagram, TikTok, X | A FlockPoster channel link through OfficeX | An **active FlockPoster connection** in the owner's OfficeX account |

If the owner's OfficeX account has no active FlockPoster connection, the four social buttons
show "Not available yet". LinkedIn stays on.

### Connection status

| Status | Meaning |
|---|---|
| `connected` | The sign-in finished. OfficeX shows the connection as ACTIVE. |
| `waiting` | The sign-in page opened, but the user did not finish it yet. |
| `opened` | A social channel sign-in opened. Check the channel in FlockPoster. |

For `waiting` and `opened`, the row shows a small **Open again** link, for a user who lost the sign-in tab. For 10 minutes it reopens the same sign-in link, so it makes no second OfficeX connection and costs no more credits.
| `failed` | The sign-in failed. The user can click the button again. |

## API

All routes return JSON. Errors are `{ "error": "<code>", "message": "<text for the user>" }`.
Signed-in routes need `Authorization: Bearer <session>`.

| Route | Auth | Body | Returns |
|---|---|---|---|
| `POST /api/auth/start` | none | `{ email }` | `{ sent: true, expires_in: 600 }` |
| `POST /api/auth/verify` | none | `{ email, code }` | `{ session, email }` |
| `GET /api/options` | none | | `{ ready, message, apps: [{ id, name, group, logo, enabled, reason }] }` |
| `GET /api/me` | session | | `{ email, connections: [{ app, name, status, at }], finished_at }` |
| `POST /api/connect` | session | `{ app, consent: true }` | `{ url }`: open it for the user |
| `POST /api/finish` | session | | `{ redirect }` |

App ids: `gmail`, `outlook`, `zohomail`, `facebook`, `instagram`, `tiktok`, `x`, `linkedin`.

### Limits

- Codes: 5 for each email and 20 for each network, each hour. 5 wrong tries end a code.
- Connections: `MAX_CONNECTIONS_PER_USER` for each user (default 8), and 6 tries every 10 minutes.
- Summary email: one for each Finish Setup. A second click with no change sends no email.

## Set up your own copy

1. Fork the repository. Copy `.env.example` to `.env`.
2. Fill in the values:

| Name | What | Where to get it |
|---|---|---|
| `SESSION_SECRET` | Signs sessions and code hashes (32+ characters) | `npm run secret` |
| `RESEND_API_KEY` | Sends the codes and the summary | resend.com → API Keys |
| `RESEND_FROM` | The sender, for example `Join <join@yourdomain.com>` | A domain that you verified in Resend |
| `ADMIN_EMAIL` | Gets the summary email | Your email |
| `OFFICEX_API_KEY` | Your OfficeX workspace (`ox_live_…`) | officex.app → Settings → New API key |
| `OFFICEX_BASE_URL` | Default `https://officex.app` | |
| `FINISH_REDIRECT_URL` | Where Finish Setup goes. Default `/done/` | Any URL |
| `HOMEPAGE_REDIRECT_URL` | Optional: send `/` to your main site | Any URL |
| `PROGRAM_NAME` | The name in emails (not `SITE_NAME`: Netlify reserves it) | |
| `MAX_CONNECTIONS_PER_USER` | Optional, default 8 | |

3. For the social buttons, connect FlockPoster (with your flockposter.com API key) in your OfficeX account.
4. Run it on your computer: `npm install`, then `npm run dev`. Open `http://localhost:8888/join/`.
   With no Resend key, local test mode shows the code on the page.
5. Deploy: `npx netlify login`, then `npx netlify init`. Add the same values in Netlify
   (Site configuration → Environment variables). Then run `npm run deploy`.
6. Custom domain: add it in Netlify. Then make a CNAME record at your DNS host to your `*.netlify.app` name.

## Costs

- Netlify free plan: 300 credits each month. Each sign-up uses a very small part of one credit.
  Each production deploy uses 15 credits.
- Resend free plan: 100 emails each day. Each user uses 1 (the code), and each Finish Setup uses 1 (the summary).
- OfficeX: each OAuth connection uses one OfficeX connection (an included one, or 30 credits from the wallet).

## Data

Netlify Blobs keeps three stores. The page keeps no passwords and no app tokens. The tokens stay in OfficeX.

| Store | Key | Value |
|---|---|---|
| `otp` | hash of the email | code hash, expiry, tries |
| `users` | hash of the email | email, connections, finished time |
| `limits` | rate-limit key | recent times |

## Files

| Path | What |
|---|---|
| `public/` | `index.html`, `join/`, `done/`, `preview/`, `skill.md`, `style.css` |
| `netlify/functions/` | `auth-start`, `auth-verify`, `options`, `me`, `connect`, `finish` |
| `netlify/lib/core.mjs` | config, sessions, storage, OfficeX and Resend calls |
| `netlify/edge-functions/home.mjs` | the optional homepage redirect |
