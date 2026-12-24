-- ============================================================================
-- STRANGER — Complete Supabase Schema, RLS, Atomic Matchmaking & Cleanup
-- ============================================================================
-- Principles:
--   * No user-facing accounts, emails, usernames, or permanent profiles.
--   * Uses Supabase Anonymous Auth internally (auth.uid() is the only trusted ID).
--   * No permanent chat messages table — messages flow over WebRTC RTCDataChannel.
--   * All queue/match/block/report mutations run via SECURITY DEFINER RPCs.
--   * Peer raw UUIDs are never exposed to the other participant.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Tables (Minimum temporary coordination state only)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.session_presence (
  user_id      uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
);

CREATE TABLE IF NOT EXISTS public.match_queue (
  user_id        uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  stranger_label text NOT NULL CHECK (stranger_label ~ '^Stranger #[0-9]{4}$'),
  joined_at      timestamptz NOT NULL DEFAULT now(),
  expires_at     timestamptz NOT NULL DEFAULT (now() + interval '5 minutes')
);

CREATE INDEX IF NOT EXISTS idx_match_queue_joined_at
  ON public.match_queue (joined_at ASC);
CREATE INDEX IF NOT EXISTS idx_match_queue_expires_at
  ON public.match_queue (expires_at);

CREATE TABLE IF NOT EXISTS public.matches (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_a    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  participant_b    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label_for_a      text NOT NULL CHECK (label_for_a ~ '^Stranger #[0-9]{4}$'),
  label_for_b      text NOT NULL CHECK (label_for_b ~ '^Stranger #[0-9]{4}$'),
  status           text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
  end_reason       text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  expires_at       timestamptz NOT NULL DEFAULT (now() + interval '2 hours'),
  ended_at         timestamptz,
  CONSTRAINT matches_no_self_match CHECK (participant_a <> participant_b)
);

CREATE INDEX IF NOT EXISTS idx_matches_participants
  ON public.matches (participant_a, participant_b);
CREATE INDEX IF NOT EXISTS idx_matches_status_expires
  ON public.matches (status, expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_matches_active_a
  ON public.matches (participant_a) WHERE status = 'active';
CREATE UNIQUE INDEX IF NOT EXISTS idx_matches_active_b
  ON public.matches (participant_b) WHERE status = 'active';

-- Physical engine-level guarantee: a user can belong to AT MOST ONE active match
-- regardless of whether they are participant_a or participant_b.
CREATE TABLE IF NOT EXISTS public.active_match_members (
  user_id  uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  role     text NOT NULL CHECK (role IN ('offerer', 'answerer')),
  joined_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_active_match_members_match
  ON public.active_match_members (match_id);

-- Temporary WebRTC SDP/ICE signaling relay (NOT for chat messages).
CREATE TABLE IF NOT EXISTS public.webrtc_signals (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_id     uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  sender_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  signal_type  text NOT NULL CHECK (signal_type IN ('offer', 'answer', 'ice_candidate')),
  payload      jsonb NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL DEFAULT (now() + interval '5 minutes'),
  CONSTRAINT webrtc_signals_no_self CHECK (sender_id <> recipient_id),
  CONSTRAINT webrtc_signals_payload_size CHECK (octet_length(payload::text) <= 16384)
);

CREATE INDEX IF NOT EXISTS idx_webrtc_signals_match_recipient
  ON public.webrtc_signals (match_id, recipient_id, id ASC);
CREATE INDEX IF NOT EXISTS idx_webrtc_signals_expires_at
  ON public.webrtc_signals (expires_at);

-- Temporary bidirectional match prevention after blocking.
CREATE TABLE IF NOT EXISTS public.blocks (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  CONSTRAINT blocks_no_self CHECK (blocker_id <> blocked_id),
  CONSTRAINT blocks_unique_pair UNIQUE (blocker_id, blocked_id)
);

CREATE INDEX IF NOT EXISTS idx_blocks_lookup
  ON public.blocks (blocker_id, blocked_id, expires_at);

-- Abuse reports. Evidence is NULL unless user explicitly checks consent.
CREATE TABLE IF NOT EXISTS public.safety_reports (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id          uuid REFERENCES public.matches(id) ON DELETE SET NULL,
  reporter_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reported_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason            text NOT NULL CHECK (reason IN (
    'harassment',
    'spam',
    'inappropriate_content',
    'privacy_risk',
    'other'
  )),
  details           text NOT NULL DEFAULT '' CHECK (char_length(details) <= 500),
  evidence_consent  boolean NOT NULL DEFAULT false,
  evidence_messages jsonb,
  created_at        timestamptz NOT NULL DEFAULT now(),
  expires_at        timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  CONSTRAINT reports_no_self CHECK (reporter_id <> reported_id),
  CONSTRAINT reports_evidence_requires_consent CHECK (
    evidence_consent = true OR evidence_messages IS NULL
  ),
  CONSTRAINT reports_evidence_size CHECK (
    evidence_messages IS NULL OR (
      jsonb_typeof(evidence_messages) = 'array'
      AND jsonb_array_length(evidence_messages) <= 5
      AND octet_length(evidence_messages::text) <= 8192
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_safety_reports_expires_at
  ON public.safety_reports (expires_at);

-- Lightweight server-enforced rate limit ledger.
CREATE TABLE IF NOT EXISTS public.rate_limit_events (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action     text NOT NULL CHECK (action IN ('search', 'signal', 'report', 'block', 'heartbeat')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_user_action_time
  ON public.rate_limit_events (user_id, action, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. Row Level Security (RLS)
-- ----------------------------------------------------------------------------

ALTER TABLE public.session_presence     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_queue          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.active_match_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webrtc_signals       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_reports       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit_events    ENABLE ROW LEVEL SECURITY;

-- Revoke broad table grants; clients interact strictly via RLS read + RPCs.
REVOKE ALL ON public.session_presence     FROM anon, authenticated;
REVOKE ALL ON public.match_queue          FROM anon, authenticated;
REVOKE ALL ON public.matches              FROM anon, authenticated;
REVOKE ALL ON public.active_match_members FROM anon, authenticated;
REVOKE ALL ON public.webrtc_signals       FROM anon, authenticated;
REVOKE ALL ON public.blocks               FROM anon, authenticated;
REVOKE ALL ON public.safety_reports       FROM anon, authenticated;
REVOKE ALL ON public.rate_limit_events    FROM anon, authenticated;

GRANT SELECT ON public.session_presence     TO authenticated;
GRANT SELECT ON public.match_queue          TO authenticated;
GRANT SELECT ON public.matches              TO authenticated;
GRANT SELECT ON public.active_match_members TO authenticated;
GRANT SELECT ON public.webrtc_signals       TO authenticated;

CREATE POLICY presence_select_own ON public.session_presence
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY queue_select_own ON public.match_queue
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY matches_select_participant ON public.matches
  FOR SELECT TO authenticated
  USING (auth.uid() = participant_a OR auth.uid() = participant_b);

CREATE POLICY active_members_select_own ON public.active_match_members
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- Only the intended recipient who is an active member of that match may read a signal.
CREATE POLICY signals_select_recipient ON public.webrtc_signals
  FOR SELECT TO authenticated
  USING (
    recipient_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.active_match_members m
      WHERE m.match_id = webrtc_signals.match_id
        AND m.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1
      FROM public.matches mt
      WHERE mt.id = webrtc_signals.match_id
        AND mt.status = 'active'
    )
  );

-- ----------------------------------------------------------------------------
-- 3. Internal Helper Functions
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public._generate_stranger_label()
RETURNS text
LANGUAGE sql
VOLATILE
SET search_path = public, pg_temp
AS $$
  SELECT 'Stranger #' || lpad((1000 + floor(random() * 9000))::int::text, 4, '0');
$$;

CREATE OR REPLACE FUNCTION public._assert_rate_limit(
  p_user_id uuid,
  p_action text,
  p_max_count integer,
  p_window interval
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.rate_limit_events
  WHERE user_id = p_user_id
    AND action = p_action
    AND created_at >= (now() - p_window);

  IF v_count >= p_max_count THEN
    RAISE EXCEPTION 'Rate limit exceeded for action %. Please wait a moment and try again.', p_action
      USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.rate_limit_events (user_id, action)
  VALUES (p_user_id, p_action);
END;
$$;

REVOKE ALL ON FUNCTION public._generate_stranger_label() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._assert_rate_limit(uuid, text, integer, interval) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Public Transactional RPC Functions (authenticated only)
-- ----------------------------------------------------------------------------

-- Join the waiting queue OR atomically pair with an eligible waiting stranger.
CREATE OR REPLACE FUNCTION public.join_match_queue()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid           uuid := auth.uid();
  v_existing      record;
  v_peer          record;
  v_match_id      uuid;
  v_my_label      text;
  v_peer_label    text;
  v_now           timestamptz := now();
  v_queue_expires timestamptz := v_now + interval '5 minutes';
  v_match_expires timestamptz := v_now + interval '2 hours';
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Anonymous session required.' USING ERRCODE = '42501';
  END IF;

  PERFORM public._assert_rate_limit(v_uid, 'search', 12, interval '1 minute');

  -- Refresh presence for this anonymous session
  INSERT INTO public.session_presence (user_id, last_seen_at, expires_at)
  VALUES (v_uid, v_now, v_now + interval '24 hours')
  ON CONFLICT (user_id) DO UPDATE
    SET last_seen_at = EXCLUDED.last_seen_at,
        expires_at   = EXCLUDED.expires_at;

  -- Serialize brief matchmaking critical section to prevent symmetric race conditions
  PERFORM pg_advisory_xact_lock(918273645);

  -- Clean expired queue rows & abandoned active matches quickly
  DELETE FROM public.match_queue WHERE expires_at <= v_now;

  UPDATE public.matches
  SET status = 'ended',
      end_reason = 'expired',
      ended_at = v_now
  WHERE status = 'active'
    AND (expires_at <= v_now OR last_activity_at <= (v_now - interval '150 seconds'));

  DELETE FROM public.active_match_members amm
  WHERE NOT EXISTS (
    SELECT 1 FROM public.matches m WHERE m.id = amm.match_id AND m.status = 'active'
  );

  -- If caller is already in an active match, return it idempotently
  SELECT
    m.id,
    amm.role,
    CASE WHEN m.participant_a = v_uid THEN m.label_for_a ELSE m.label_for_b END AS stranger_label,
    m.created_at,
    m.expires_at
  INTO v_existing
  FROM public.active_match_members amm
  JOIN public.matches m ON m.id = amm.match_id
  WHERE amm.user_id = v_uid
    AND m.status = 'active'
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'status', 'matched',
      'match_id', v_existing.id,
      'role', v_existing.role,
      'stranger_label', v_existing.stranger_label,
      'started_at', v_existing.created_at,
      'expires_at', v_existing.expires_at
    );
  END IF;

  v_my_label := public._generate_stranger_label();

  -- Pick oldest eligible waiting stranger who is:
  --   * not self
  --   * not expired
  --   * not already in an active match
  --   * not mutually blocked with caller
  SELECT q.user_id, q.stranger_label
  INTO v_peer
  FROM public.match_queue q
  WHERE q.user_id <> v_uid
    AND q.expires_at > v_now
    AND NOT EXISTS (
      SELECT 1 FROM public.active_match_members amm WHERE amm.user_id = q.user_id
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE b.expires_at > v_now
        AND (
          (b.blocker_id = v_uid AND b.blocked_id = q.user_id)
          OR (b.blocker_id = q.user_id AND b.blocked_id = v_uid)
        )
    )
  ORDER BY q.joined_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF FOUND THEN
    v_peer_label := v_peer.stranger_label;

    -- Remove both sides from queue before creating match
    DELETE FROM public.match_queue WHERE user_id IN (v_uid, v_peer.user_id);

    -- Peer waited first -> participant_a ('offerer'); caller -> participant_b ('answerer')
    INSERT INTO public.matches (
      participant_a,
      participant_b,
      label_for_a,
      label_for_b,
      status,
      created_at,
      last_activity_at,
      expires_at
    )
    VALUES (
      v_peer.user_id,
      v_uid,
      v_my_label,
      v_peer_label,
      'active',
      v_now,
      v_now,
      v_match_expires
    )
    RETURNING id INTO v_match_id;

    INSERT INTO public.active_match_members (user_id, match_id, role)
    VALUES
      (v_peer.user_id, v_match_id, 'offerer'),
      (v_uid,          v_match_id, 'answerer');

    RETURN jsonb_build_object(
      'status', 'matched',
      'match_id', v_match_id,
      'role', 'answerer',
      'stranger_label', v_peer_label,
      'started_at', v_now,
      'expires_at', v_match_expires
    );
  END IF;

  -- Otherwise place/refresh caller in the waiting queue
  INSERT INTO public.match_queue (user_id, stranger_label, joined_at, expires_at)
  VALUES (v_uid, v_my_label, v_now, v_queue_expires)
  ON CONFLICT (user_id) DO UPDATE
    SET stranger_label = EXCLUDED.stranger_label,
        joined_at      = EXCLUDED.joined_at,
        expires_at     = EXCLUDED.expires_at;

  RETURN jsonb_build_object(
    'status', 'queued',
    'expires_at', v_queue_expires
  );
END;
$$;

-- Cancel waiting search safely.
CREATE OR REPLACE FUNCTION public.leave_match_queue()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Anonymous session required.' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.match_queue WHERE user_id = v_uid;
  RETURN true;
END;
$$;

-- Retrieve caller's active match without exposing peer's raw UUID.
CREATE OR REPLACE FUNCTION public.get_current_match()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Anonymous session required.' USING ERRCODE = '42501';
  END IF;

  SELECT
    m.id,
    amm.role,
    CASE WHEN m.participant_a = v_uid THEN m.label_for_a ELSE m.label_for_b END AS stranger_label,
    m.created_at,
    m.expires_at
  INTO v_row
  FROM public.active_match_members amm
  JOIN public.matches m ON m.id = amm.match_id
  WHERE amm.user_id = v_uid
    AND m.status = 'active'
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'match_id', v_row.id,
    'role', v_row.role,
    'stranger_label', v_row.stranger_label,
    'started_at', v_row.created_at,
    'expires_at', v_row.expires_at
  );
END;
$$;

-- Send an authorized WebRTC SDP/ICE signal; recipient is resolved server-side!
CREATE OR REPLACE FUNCTION public.send_webrtc_signal(
  p_match_id    uuid,
  p_signal_type text,
  p_payload     jsonb
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid       uuid := auth.uid();
  v_recipient uuid;
  v_signal_id bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Anonymous session required.' USING ERRCODE = '42501';
  END IF;

  IF p_signal_type NOT IN ('offer', 'answer', 'ice_candidate') THEN
    RAISE EXCEPTION 'Invalid signal type.' USING ERRCODE = '22023';
  END IF;

  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'Invalid signal payload.' USING ERRCODE = '22023';
  END IF;

  IF octet_length(p_payload::text) > 16384 THEN
    RAISE EXCEPTION 'Signal payload exceeds allowed size.' USING ERRCODE = '22001';
  END IF;

  PERFORM public._assert_rate_limit(v_uid, 'signal', 90, interval '1 minute');

  SELECT CASE
    WHEN m.participant_a = v_uid THEN m.participant_b
    WHEN m.participant_b = v_uid THEN m.participant_a
    ELSE NULL
  END
  INTO v_recipient
  FROM public.matches m
  WHERE m.id = p_match_id
    AND m.status = 'active';

  IF v_recipient IS NULL THEN
    RAISE EXCEPTION 'Match is not active or you are not a participant.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.webrtc_signals (
    match_id,
    sender_id,
    recipient_id,
    signal_type,
    payload,
    expires_at
  )
  VALUES (
    p_match_id,
    v_uid,
    v_recipient,
    p_signal_type,
    p_payload,
    now() + interval '5 minutes'
  )
  RETURNING id INTO v_signal_id;

  UPDATE public.matches
  SET last_activity_at = now()
  WHERE id = p_match_id;

  RETURN v_signal_id;
END;
$$;

-- Cleanly close an active match and immediately purge all signaling payloads.
CREATE OR REPLACE FUNCTION public.end_match_session(
  p_match_id uuid,
  p_reason   text DEFAULT 'left'
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid        uuid := auth.uid();
  v_safe_reason text;
  v_updated    integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Anonymous session required.' USING ERRCODE = '42501';
  END IF;

  v_safe_reason := CASE
    WHEN p_reason IN ('left', 'next', 'blocked', 'reported', 'connection_failed') THEN p_reason
    ELSE 'left'
  END;

  UPDATE public.matches
  SET status = 'ended',
      end_reason = v_safe_reason,
      ended_at = now()
  WHERE id = p_match_id
    AND status = 'active'
    AND (participant_a = v_uid OR participant_b = v_uid);

  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_updated > 0 THEN
    DELETE FROM public.active_match_members WHERE match_id = p_match_id;
    DELETE FROM public.webrtc_signals       WHERE match_id = p_match_id;
  END IF;

  DELETE FROM public.match_queue WHERE user_id = v_uid;
  RETURN v_updated > 0;
END;
$$;

-- Block peer from current/recent match so neither user is paired again soon.
CREATE OR REPLACE FUNCTION public.block_current_peer(p_match_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid  uuid := auth.uid();
  v_peer uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Anonymous session required.' USING ERRCODE = '42501';
  END IF;

  PERFORM public._assert_rate_limit(v_uid, 'block', 20, interval '10 minutes');

  SELECT CASE
    WHEN m.participant_a = v_uid THEN m.participant_b
    WHEN m.participant_b = v_uid THEN m.participant_a
    ELSE NULL
  END
  INTO v_peer
  FROM public.matches m
  WHERE m.id = p_match_id
    AND (m.status = 'active' OR m.ended_at >= (now() - interval '15 minutes'));

  IF v_peer IS NULL THEN
    RAISE EXCEPTION 'Match not found or no longer eligible for blocking.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.blocks (blocker_id, blocked_id, expires_at)
  VALUES (v_uid, v_peer, now() + interval '7 days')
  ON CONFLICT (blocker_id, blocked_id) DO UPDATE
    SET expires_at = EXCLUDED.expires_at;

  PERFORM public.end_match_session(p_match_id, 'blocked');
  RETURN true;
END;
$$;

-- Submit an abuse report; evidence is persisted ONLY with explicit user consent.
CREATE OR REPLACE FUNCTION public.submit_safety_report(
  p_match_id          uuid,
  p_reason            text,
  p_details           text DEFAULT '',
  p_include_evidence  boolean DEFAULT false,
  p_evidence_messages jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid      uuid := auth.uid();
  v_peer     uuid;
  v_report_id uuid;
  v_evidence jsonb := NULL;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Anonymous session required.' USING ERRCODE = '42501';
  END IF;

  PERFORM public._assert_rate_limit(v_uid, 'report', 5, interval '10 minutes');

  IF p_reason NOT IN ('harassment', 'spam', 'inappropriate_content', 'privacy_risk', 'other') THEN
    RAISE EXCEPTION 'Invalid report reason.' USING ERRCODE = '22023';
  END IF;

  IF char_length(COALESCE(p_details, '')) > 500 THEN
    RAISE EXCEPTION 'Report details exceed 500 characters.' USING ERRCODE = '22001';
  END IF;

  SELECT CASE
    WHEN m.participant_a = v_uid THEN m.participant_b
    WHEN m.participant_b = v_uid THEN m.participant_a
    ELSE NULL
  END
  INTO v_peer
  FROM public.matches m
  WHERE m.id = p_match_id
    AND (m.status = 'active' OR m.ended_at >= (now() - interval '15 minutes'));

  IF v_peer IS NULL THEN
    RAISE EXCEPTION 'Match not found or no longer eligible for reporting.' USING ERRCODE = '42501';
  END IF;

  IF COALESCE(p_include_evidence, false) = true AND p_evidence_messages IS NOT NULL THEN
    IF jsonb_typeof(p_evidence_messages) <> 'array'
       OR jsonb_array_length(p_evidence_messages) > 5
       OR octet_length(p_evidence_messages::text) > 8192 THEN
      RAISE EXCEPTION 'Selected evidence exceeds allowed limits (max 5 messages).' USING ERRCODE = '22001';
    END IF;
    v_evidence := p_evidence_messages;
  END IF;

  INSERT INTO public.safety_reports (
    match_id,
    reporter_id,
    reported_id,
    reason,
    details,
    evidence_consent,
    evidence_messages,
    expires_at
  )
  VALUES (
    p_match_id,
    v_uid,
    v_peer,
    p_reason,
    COALESCE(btrim(p_details), ''),
    COALESCE(p_include_evidence, false),
    v_evidence,
    now() + interval '30 days'
  )
  RETURNING id INTO v_report_id;

  RETURN jsonb_build_object('ok', true, 'report_id', v_report_id);
END;
$$;

-- Keep active queue / match alive and detect abandoned browsers.
CREATE OR REPLACE FUNCTION public.heartbeat_session(p_match_id uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Anonymous session required.' USING ERRCODE = '42501';
  END IF;

  PERFORM public._assert_rate_limit(v_uid, 'heartbeat', 10, interval '1 minute');

  INSERT INTO public.session_presence (user_id, last_seen_at, expires_at)
  VALUES (v_uid, v_now, v_now + interval '24 hours')
  ON CONFLICT (user_id) DO UPDATE
    SET last_seen_at = EXCLUDED.last_seen_at,
        expires_at   = EXCLUDED.expires_at;

  UPDATE public.match_queue
  SET expires_at = LEAST(joined_at + interval '10 minutes', v_now + interval '2 minutes')
  WHERE user_id = v_uid;

  IF p_match_id IS NOT NULL THEN
    UPDATE public.matches
    SET last_activity_at = v_now
    WHERE id = p_match_id
      AND status = 'active'
      AND (participant_a = v_uid OR participant_b = v_uid);
  END IF;

  RETURN true;
END;
$$;

-- Scheduled cleanup function (service_role ONLY).
CREATE OR REPLACE FUNCTION public.cleanup_expired_stranger_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now             timestamptz := now();
  v_queue_deleted   integer := 0;
  v_matches_ended   integer := 0;
  v_signals_deleted integer := 0;
  v_blocks_deleted  integer := 0;
  v_reports_deleted integer := 0;
  v_limits_deleted  integer := 0;
BEGIN
  DELETE FROM public.match_queue WHERE expires_at <= v_now;
  GET DIAGNOSTICS v_queue_deleted = ROW_COUNT;

  UPDATE public.matches
  SET status = 'ended',
      end_reason = 'expired',
      ended_at = v_now
  WHERE status = 'active'
    AND (expires_at <= v_now OR last_activity_at <= (v_now - interval '150 seconds'));
  GET DIAGNOSTICS v_matches_ended = ROW_COUNT;

  DELETE FROM public.active_match_members amm
  WHERE NOT EXISTS (
    SELECT 1 FROM public.matches m WHERE m.id = amm.match_id AND m.status = 'active'
  );

  DELETE FROM public.webrtc_signals ws
  WHERE ws.expires_at <= v_now
     OR NOT EXISTS (
       SELECT 1 FROM public.matches m WHERE m.id = ws.match_id AND m.status = 'active'
     );
  GET DIAGNOSTICS v_signals_deleted = ROW_COUNT;

  DELETE FROM public.blocks WHERE expires_at <= v_now;
  GET DIAGNOSTICS v_blocks_deleted = ROW_COUNT;

  DELETE FROM public.safety_reports WHERE expires_at <= v_now;
  GET DIAGNOSTICS v_reports_deleted = ROW_COUNT;

  DELETE FROM public.rate_limit_events WHERE created_at <= (v_now - interval '1 hour');
  GET DIAGNOSTICS v_limits_deleted = ROW_COUNT;

  -- Remove ended matches older than 1 hour so minimal temporary records remain
  DELETE FROM public.matches
  WHERE status = 'ended'
    AND ended_at <= (v_now - interval '1 hour');

  DELETE FROM public.session_presence WHERE expires_at <= v_now;

  RETURN jsonb_build_object(
    'queue_deleted', v_queue_deleted,
    'matches_ended', v_matches_ended,
    'signals_deleted', v_signals_deleted,
    'blocks_deleted', v_blocks_deleted,
    'reports_deleted', v_reports_deleted,
    'rate_limits_deleted', v_limits_deleted,
    'cleaned_at', v_now
  );
END;
$$;

-- Strict function permissions
REVOKE ALL ON FUNCTION public.join_match_queue() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.leave_match_queue() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_current_match() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.send_webrtc_signal(uuid, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.end_match_session(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.block_current_peer(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_safety_report(uuid, text, text, boolean, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.heartbeat_session(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cleanup_expired_stranger_data() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.join_match_queue() TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_match_queue() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_current_match() TO authenticated;
GRANT EXECUTE ON FUNCTION public.send_webrtc_signal(uuid, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.end_match_session(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.block_current_peer(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_safety_report(uuid, text, text, boolean, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.heartbeat_session(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_stranger_data() TO service_role;

-- ----------------------------------------------------------------------------
-- 5. Supabase Realtime Configuration
-- ----------------------------------------------------------------------------

ALTER TABLE public.matches REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'matches'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.matches;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'webrtc_signals'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.webrtc_signals;
  END IF;
END;
$$;
