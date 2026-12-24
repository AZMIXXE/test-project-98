# STRANGER

A calm, light-mode anonymous one-to-one text chat web application built with **React**, **TypeScript**, **Vite**, **Tailwind CSS**, **Radix / shadcn/ui primitives**, **Supabase** (Anonymous Auth, PostgreSQL atomic matchmaking, RLS, Realtime signaling, Edge Functions), and **WebRTC `RTCDataChannel`**.

Designed to deploy serverlessly on **Vercel + Supabase** with no VPS or Docker host required.

## What's Inside

- **Zero user-facing accounts**: Uses silent, memory-only Supabase Anonymous Auth (`persistSession: false`) so users never see a signup or login screen while the database still enforces strict `auth.uid()` authorization.
- **Atomic matchmaking engine**: PostgreSQL RPCs with `pg_advisory_xact_lock`, `FOR UPDATE SKIP LOCKED`, and a physical `active_match_members` primary-key guarantee preventing self-matching, duplicate active matches, and unauthorized third-party access.
- **Encrypted peer-to-peer text chat**: Messages travel directly over `RTCDataChannel`—no chat messages table, zero message logging, and immediate local transcript wipe on Leave/Next/Block.
- **Safety controls**: 7-day bidirectional **Block**, confidential **Report** with explicit opt-in consent before attaching up to 5 selected recent messages, sliding-window spam rate limits, and automated cleanup of expired sessions/signals.
- **Pages**: `/` (Landing), `/match` (Matchmaking with all 8 states), `/chat` (Distraction-free chat), `/privacy` (Privacy Policy & WebRTC disclosure), `/terms` (Terms & Community Guidelines).

## Quick Start (Local Development)

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY from your Supabase project

# 3. Run unit tests (protocol, signaling, rate limits, matchmaking invariants)
npm test

# 4. Type-check
npm run lint

# 5. Start development server
npm run dev

# 6. Build for production
npm run build
```

## Required External Setup

Because STRANGER uses managed serverless services instead of a self-hosted server, you need:

1. A free **Supabase** project — run `supabase/migrations/20261224000000_stranger_init.sql` and enable **Anonymous Sign-Ins**.
2. A free **Vercel** account — import this repo and add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. *(Optional, recommended for restrictive mobile/corporate Wi-Fi)* **Cloudflare Calls** or **Metered.ca** TURN credentials configured in Supabase Edge Function secrets.

See **[DEPLOYMENT.md](./DEPLOYMENT.md)** for exact step-by-step instructions, custom domain setup, Edge Function deployment, cleanup scheduling, free-tier limits, and two-browser testing.
