// Supabase Edge Function: ice-servers
// Returns STUN/TURN iceServers for authenticated anonymous sessions without
// exposing TURN API tokens or static credentials in the browser bundle.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const DEFAULT_STUN_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
];

function getCorsHeaders(origin: string | null): Record<string, string> {
  const allowedOrigin = Deno.env.get('ALLOWED_ORIGIN');
  const resolvedOrigin = allowedOrigin
    ? origin === allowedOrigin
      ? allowedOrigin
      : 'null'
    : origin ?? 'null';

  return {
    'Access-Control-Allow-Origin': resolvedOrigin || 'null',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

Deno.serve(async (req: Request) => {
  const cors = getCorsHeaders(req.headers.get('Origin'));

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const authHeader = req.headers.get('Authorization');

  if (!supabaseUrl || !supabaseAnonKey || !authHeader) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  // Verify caller holds a valid Supabase Anonymous Auth JWT
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return new Response(JSON.stringify({ error: 'Invalid session' }), {
      status: 401,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  // Option A: Cloudflare Calls short-lived TURN credentials (recommended)
  const cfKeyId = Deno.env.get('CLOUDFLARE_TURN_KEY_ID');
  const cfApiToken = Deno.env.get('CLOUDFLARE_TURN_API_TOKEN');
  if (cfKeyId && cfApiToken) {
    try {
      const cfRes = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfKeyId)}/credentials/generate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfApiToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ttl: 3600 }),
        }
      );
      if (cfRes.ok) {
        const payload = await cfRes.json();
        if (payload?.iceServers) {
          return new Response(
            JSON.stringify({
              iceServers: [...DEFAULT_STUN_SERVERS, payload.iceServers],
              turnConfigured: true,
              provider: 'cloudflare',
            }),
            { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } }
          );
        }
      }
    } catch {
      // Fall through safely to next option or STUN-only
    }
  }

  // Option B: Metered.ca dynamic TURN credentials
  const meteredDomain = Deno.env.get('METERED_APP_DOMAIN');
  const meteredApiKey = Deno.env.get('METERED_API_KEY');
  if (meteredDomain && meteredApiKey) {
    try {
      const url = new URL(`https://${meteredDomain}/api/v1/turn/credentials`);
      url.searchParams.set('apiKey', meteredApiKey);
      const res = await fetch(url.toString(), { method: 'GET' });
      if (res.ok) {
        const servers = await res.json();
        if (Array.isArray(servers) && servers.length > 0) {
          return new Response(
            JSON.stringify({
              iceServers: servers,
              turnConfigured: true,
              provider: 'metered',
            }),
            { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } }
          );
        }
      }
    } catch {
      // Fall through safely
    }
  }

  // Option C: Static TURN credentials kept server-side in Supabase secrets
  const staticTurnUrls = Deno.env.get('TURN_URLS');
  const staticTurnUsername = Deno.env.get('TURN_USERNAME');
  const staticTurnCredential = Deno.env.get('TURN_CREDENTIAL');
  if (staticTurnUrls && staticTurnUsername && staticTurnCredential) {
    const urls = staticTurnUrls
      .split(',')
      .map((u: string) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      return new Response(
        JSON.stringify({
          iceServers: [
            ...DEFAULT_STUN_SERVERS,
            {
              urls,
              username: staticTurnUsername,
              credential: staticTurnCredential,
            },
          ],
          turnConfigured: true,
          provider: 'static',
        }),
        { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } }
      );
    }
  }

  // Default: STUN-only (direct peer-to-peer; restrictive NATs may require TURN)
  return new Response(
    JSON.stringify({
      iceServers: DEFAULT_STUN_SERVERS,
      turnConfigured: false,
      provider: 'stun-only',
    }),
    { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } }
  );
});
