import type { SupabaseClient } from '@supabase/supabase-js';

export interface IceConfigResult {
  iceServers: RTCIceServer[];
  turnConfigured: boolean;
  source: 'edge-function' | 'env' | 'default-stun';
}

const FALLBACK_STUN_URLS = [
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
];

function parseEnvList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildEnvIceConfig(): IceConfigResult {
  const stunUrls = parseEnvList(import.meta.env.VITE_STUN_URLS);
  const iceServers: RTCIceServer[] = [
    { urls: stunUrls.length > 0 ? stunUrls : FALLBACK_STUN_URLS },
  ];

  const turnUrls = parseEnvList(import.meta.env.VITE_TURN_URLS);
  const turnUsername = (import.meta.env.VITE_TURN_USERNAME ?? '').trim();
  const turnCredential = (import.meta.env.VITE_TURN_CREDENTIAL ?? '').trim();

  if (turnUrls.length > 0 && turnUsername && turnCredential) {
    iceServers.push({
      urls: turnUrls,
      username: turnUsername,
      credential: turnCredential,
    });
    return { iceServers, turnConfigured: true, source: 'env' };
  }

  return { iceServers, turnConfigured: false, source: 'default-stun' };
}

/**
 * Prefers the authenticated Supabase `ice-servers` Edge Function so TURN API
 * tokens remain server-side. Falls back cleanly to VITE_* STUN/TURN env config.
 */
export async function loadIceConfig(
  supabase: SupabaseClient
): Promise<IceConfigResult> {
  try {
    const { data, error } = await supabase.functions.invoke('ice-servers', {
      method: 'POST',
    });

    if (!error && data && Array.isArray(data.iceServers) && data.iceServers.length > 0) {
      return {
        iceServers: data.iceServers as RTCIceServer[],
        turnConfigured: Boolean(data.turnConfigured),
        source: 'edge-function',
      };
    }
  } catch {
    // Edge Function may not be deployed yet — fall back to configured STUN/TURN env
  }

  return buildEnvIceConfig();
}
