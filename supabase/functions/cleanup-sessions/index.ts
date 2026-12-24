// Supabase Edge Function: cleanup-sessions
// Triggered via Supabase Cron / pg_cron / scheduled HTTP POST to purge expired
// queue entries, abandoned matches, WebRTC signaling rows, old blocks/reports,
// and stale anonymous auth users. Protected by CLEANUP_CRON_SECRET.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i += 1) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const expectedSecret = Deno.env.get('CLEANUP_CRON_SECRET');
  const authHeader = req.headers.get('Authorization') ?? '';
  const providedSecret = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : '';

  if (!expectedSecret || !providedSecret || !timingSafeEqual(expectedSecret, providedSecret)) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: 'Server misconfigured' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: dbResult, error: dbError } = await adminClient.rpc(
    'cleanup_expired_stranger_data'
  );

  if (dbError) {
    return new Response(JSON.stringify({ error: dbError.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Also prune expired anonymous auth accounts older than 24 hours with no active presence
  let anonUsersDeleted = 0;
  try {
    const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
    const { data: usersPage } = await adminClient.auth.admin.listUsers({
      page: 1,
      perPage: 100,
    });
    const { data: activeMembers } = await adminClient
      .from('active_match_members')
      .select('user_id');
    const activeSet = new Set(
      (activeMembers ?? []).map((row: { user_id: string }) => row.user_id)
    );

    const staleAnonUsers = (usersPage?.users ?? []).filter(
      (user: {
        id: string;
        is_anonymous?: boolean;
        last_sign_in_at?: string;
        created_at: string;
      }) => {
        if (!user.is_anonymous || activeSet.has(user.id)) return false;
        const lastSignIn = user.last_sign_in_at
          ? Date.parse(user.last_sign_in_at)
          : Date.parse(user.created_at);
        return Number.isFinite(lastSignIn) && lastSignIn < cutoffMs;
      }
    );

    for (const user of staleAnonUsers) {
      const { error: delErr } = await adminClient.auth.admin.deleteUser(user.id);
      if (!delErr) anonUsersDeleted += 1;
    }
  } catch {
    // Non-fatal; DB cleanup already completed
  }

  return new Response(
    JSON.stringify({
      ok: true,
      database: dbResult,
      stale_anonymous_users_deleted: anonUsersDeleted,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
});
