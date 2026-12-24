# STRANGER — Production Deployment Guide (Vercel + Supabase + WebRTC)

No VPS, Docker host, or self-managed Node.js server is required. Everything runs on **Vercel** (frontend hosting), **Supabase** (anonymous auth, atomic matchmaking, RLS, Realtime signaling, Edge Functions), and **WebRTC** (direct encrypted peer-to-peer text messages).

---

## Architecture Overview

```text
Browser A (Vercel SPA)                         Browser B (Vercel SPA)
  ├─ Anonymous JWT (memory-only)                 ├─ Anonymous JWT (memory-only)
  ├─ join_match_queue() RPC ──► Supabase DB ◄── join_match_queue() RPC
  ├─ SDP/ICE signals ◄── Supabase Realtime ──► SDP/ICE signals (RLS protected)
  └──────── Encrypted WebRTC RTCDataChannel (direct P2P text) ────────┘
                     (Never stored in the database)
```

### Anonymous Auth vs. No User-Facing Account
- Users **never** see a signup, login, email, or password screen.
- Behind the scenes, `supabase.auth.signInAnonymously()` issues a temporary JWT held strictly in JavaScript memory (`persistSession: false`).
- That JWT lets PostgreSQL enforce `auth.uid()` securely on every queue, match, signal, block, and report call—so clients can never impersonate peers or inject signals into another match.
- Expired anonymous users are automatically pruned by the `cleanup-sessions` Edge Function.

### WebRTC Privacy & Network Reality
- Direct WebRTC connections can reveal network metadata (such as your IP address) to the matched peer during ICE negotiation unless traffic is routed through a TURN relay.
- Public STUN servers work on most home Wi-Fi networks, but **corporate Wi-Fi, strict NATs, and some mobile networks need a TURN relay server** for reliable connections.

---

## Step 1 — Create a Supabase Project

1. Sign up at [supabase.com](https://supabase.com) and click **New Project**.
2. Choose a region closest to your users, set a strong database password, and wait ~2 minutes for provisioning.
3. Open **Project Settings → API** and copy:
   - **Project URL** (`https://<your-ref>.supabase.co`)
   - **anon / publishable key** (`eyJ...` or `sb_publishable_...`)
   - Never copy `service_role` into Vercel frontend variables!

## Step 2 — Run the Database Migration

1. In Supabase Dashboard, open **SQL Editor → New Query**.
2. Paste the entire contents of `supabase/migrations/20261224000000_stranger_init.sql`.
3. Click **Run**.
4. Verify under **Database → Tables** that these tables exist with **RLS enabled**:
   `session_presence`, `match_queue`, `matches`, `active_match_members`, `webrtc_signals`, `blocks`, `safety_reports`, `rate_limit_events`.
   *(Confirm there is NO chat messages table.)*

## Step 3 — Enable Anonymous Sign-Ins

1. Open **Authentication → Providers → Anonymous Sign-Ins**.
2. Toggle **Enable Anonymous Sign-Ins** to **ON** and save.
3. *(Optional hardening)* Under **Authentication → Rate Limits**, keep signup rate limits active to deter bot floods.

## Step 4 — Verify Realtime Configuration

1. Open **Database → Publications → supabase_realtime**.
2. Confirm `matches` and `webrtc_signals` are toggled **ON** (the SQL migration adds them automatically).

## Step 5 — Deploy Supabase Edge Functions (Recommended)

Install the [Supabase CLI](https://supabase.com/docs/guides/cli), then run:

```bash
supabase login
supabase link --project-ref <your-project-ref>

# 1. Secret protecting the cleanup endpoint
supabase secrets set CLEANUP_CRON_SECRET="$(openssl rand -hex 32)"

# 2. Optional: restrict CORS on ice-servers to your production domain
supabase secrets set ALLOWED_ORIGIN="https://your-domain.vercel.app"

# 3. Deploy functions
supabase functions deploy ice-servers
supabase functions deploy cleanup-sessions
```

### Schedule Automatic Cleanup (Every 5 Minutes)

In **Supabase Dashboard → SQL Editor**, enable `pg_cron` + `pg_net` (or run via an external free cron like cron-job.org sending `POST` with `Authorization: Bearer <CLEANUP_CRON_SECRET>`):

```sql
-- Option A: Direct SQL cleanup every 5 minutes using pg_cron (simplest!)
CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.schedule(
  'stranger-cleanup-expired',
  '*/5 * * * *',
  $$SELECT public.cleanup_expired_stranger_data();$$
);
```

*(Note: running `cleanup-sessions` Edge Function additionally deletes stale anonymous `auth.users` rows older than 24 hours.)*

## Step 6 — Configure STUN & Optional TURN

By default, STRANGER uses public Google STUN servers (`stun:stun.l.google.com:19302`).

For reliable connections across strict mobile/corporate firewalls, configure **one** TURN option in **Supabase Edge Function Secrets** (never in `VITE_*`!):

- **Option A — Cloudflare Calls TURN (recommended)**:
  Create a TURN key in Cloudflare Dashboard → Calls → TURN, then:
  ```bash
  supabase secrets set CLOUDFLARE_TURN_KEY_ID="your-key-id"
  supabase secrets set CLOUDFLARE_TURN_API_TOKEN="your-api-token"
  ```
- **Option B — Metered.ca TURN**:
  ```bash
  supabase secrets set METERED_APP_DOMAIN="yourapp.metered.live"
  supabase secrets set METERED_API_KEY="your-api-key"
  ```
- **Option C — Custom TURN server**:
  ```bash
  supabase secrets set TURN_URLS="turns:turn.example.com:5349"
  supabase secrets set TURN_USERNAME="your-user"
  supabase secrets set TURN_CREDENTIAL="your-password"
  ```

## Step 7 — Environment Variables

Copy `.env.example` to `.env.local` for local testing and add these in **Vercel → Project Settings → Environment Variables**:

| Variable | Required | Where | Purpose |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Vercel / `.env.local` | Supabase Project URL |
| `VITE_SUPABASE_ANON_KEY` | Yes | Vercel / `.env.local` | Supabase publishable anon key |
| `VITE_STUN_URLS` | No | Vercel / `.env.local` | Custom comma-separated STUN URLs |
| `VITE_TURN_*` | No | Vercel / `.env.local` | Fallback static TURN (prefer Edge Function secrets instead) |
| `CLEANUP_CRON_SECRET` | Yes (Edge) | Supabase Secrets | Protects `cleanup-sessions` |
| `CLOUDFLARE_TURN_*` / `METERED_*` | Recommended | Supabase Secrets | Short-lived TURN relay credentials |
| `ALLOWED_ORIGIN` | Recommended | Supabase Secrets | Restricts `ice-servers` CORS origin |

## Step 8 — Deploy to Vercel

1. Push this repository to GitHub / GitLab / Bitbucket.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Framework Preset: **Vite**.
   - Build Command: `npm run build`
   - Output Directory: `dist`
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Environment Variables**.
5. Click **Deploy**. (`vercel.json` already configures SPA fallback routing and privacy headers.)

## Step 9 — Connect a Custom Domain

1. In **Vercel → Project Settings → Domains**, add your domain (e.g. `strangerchat.app`).
2. Add the displayed DNS `A` / `CNAME` records at your domain registrar.
3. Vercel automatically issues HTTPS/TLS certificates (required by browsers for WebRTC).
4. Update Supabase `ALLOWED_ORIGIN` secret to match your final custom domain.

## Step 10 — Live Two-Browser Testing Checklist

Open your deployed URL in **Browser A** (normal window) and **Browser B** (incognito window or phone on cellular data):

1. Click **Find a Stranger** in both browsers → accept guidelines → verify both transition to `Connected` with `Stranger #XXXX`.
2. Open a **3rd incognito window** → verify it waits in queue and never joins the occupied match.
3. Send messages both ways → verify instant delivery, timestamps, `Enter` send, and `Shift + Enter` newline.
4. Check Supabase Table Editor → confirm **zero chat message rows exist anywhere**.
5. Click **Next Stranger** → verify old chat clears cleanly and partner sees `Stranger disconnected`.
6. Test **Cancel Search**, **Leave Chat**, **Block** (confirm they don't immediately re-match), and **Report** (verify evidence checkbox is unchecked by default).
7. Refresh mid-chat → verify graceful recovery view and tab-close warning.

---

## Free-Tier Limits & Possible Costs

| Service | Free Tier | When Paid Costs May Apply |
| --- | --- | --- |
| **Vercel Hobby** | 100 GB bandwidth/mo, free HTTPS & custom domains | High traffic or commercial teams (Pro ~$20/mo) |
| **Supabase Free** | 500 MB DB, 50k MAU, 200 concurrent Realtime connections, 500k Edge Function calls/mo | Beyond 200 concurrent Realtime users, higher MAU, or inactive project auto-pause after 7 days (Pro ~$25/mo) |
| **Google STUN** | Free | No cost; handles direct P2P discovery only |
| **TURN Relay** | Metered.ca offers ~20 GB/mo free; Cloudflare Calls offers generous monthly free GB allowance | Only charged for relayed bandwidth when direct P2P fails (text messages are tiny — **a few KB per chat**, so 1 GB carries hundreds of thousands of text conversations) |
