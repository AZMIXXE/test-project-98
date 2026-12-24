import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { MatchmakingService } from '@/src/services/matchmakingService';
import { loadIceConfig } from '@/src/services/iceConfig';
import { getSupabaseClient, isSupabaseConfigured } from '@/src/services/supabaseClient';
import type {
  ChatMessage,
  MatchmakingCallbacks,
  MatchRole,
  MatchSessionInfo,
  MatchStatus,
  ReportPayload,
} from '@/src/types/chat';
import { generateId } from '@/src/utils/format';
import {
  buildConsentedEvidence,
  parseDataChannelFrame,
  PROTOCOL_LIMITS,
  SlidingWindowRateLimiter,
  validateOutboundMessage,
  validateSignalPayload,
} from '@/src/utils/protocol';

interface MatchRpcResponse {
  status: 'matched' | 'queued';
  match_id?: string;
  role?: MatchRole;
  stranger_label?: string;
  started_at?: string;
  expires_at?: string;
}

const HEARTBEAT_INTERVAL_MS = 25_000;
const QUEUE_FALLBACK_POLL_MS = 4_000;
const CONNECT_TIMEOUT_MS = 22_000;
const RECONNECT_GRACE_MS = 12_000;

/**
 * Production matchmaking & peer-to-peer WebRTC service backed by:
 *   - Supabase Anonymous Auth (silent, in-memory, zero user-facing login)
 *   - Supabase PostgreSQL RPCs (atomic matchmaking, RLS, blocks, reports)
 *   - Supabase Realtime (authorized SDP/ICE signaling ONLY)
 *   - WebRTC RTCDataChannel (direct peer-to-peer text messages; never persisted)
 */
export class SupabaseWebRTCMatchmakingService implements MatchmakingService {
  readonly isConfigured = isSupabaseConfigured;

  private callbacks: MatchmakingCallbacks | null = null;
  private status: MatchStatus = 'idle';
  private userId: string | null = null;
  private activeMatch: MatchSessionInfo | null = null;
  private recentMatchId: string | null = null;
  private turnConfigured = false;

  private peerConnection: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private queueChannel: RealtimeChannel | null = null;
  private matchChannel: RealtimeChannel | null = null;
  private signalChannel: RealtimeChannel | null = null;

  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private queuePollTimer: ReturnType<typeof setInterval> | null = null;
  private connectTimeoutTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectGraceTimer: ReturnType<typeof setTimeout> | null = null;

  private pendingIceCandidates: RTCIceCandidateInit[] = [];
  private processedSignalIds = new Set<number>();
  private seenMessageIds = new Set<string>();
  private makingOffer = false;
  private initialOfferSent = false;

  private outboundMsgLimiter = new SlidingWindowRateLimiter(
    PROTOCOL_LIMITS.maxMessagesPerWindow,
    PROTOCOL_LIMITS.messageWindowMs
  );
  private inboundMsgLimiter = new SlidingWindowRateLimiter(
    PROTOCOL_LIMITS.maxMessagesPerWindow + 5,
    PROTOCOL_LIMITS.messageWindowMs
  );
  private typingLimiter = new SlidingWindowRateLimiter(
    PROTOCOL_LIMITS.maxTypingFramesPerWindow,
    PROTOCOL_LIMITS.typingWindowMs
  );

  private getClient(): SupabaseClient {
    const client = getSupabaseClient();
    if (!client) {
      throw new Error(
        'Backend is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to connect.'
      );
    }
    return client;
  }

  private setStatus(next: MatchStatus, message?: string): void {
    this.status = next;
    this.callbacks?.onStatusChange(next, message);
  }

  private async ensureAnonymousSession(): Promise<{ client: SupabaseClient; userId: string }> {
    const client = this.getClient();
    const { data: sessionData } = await client.auth.getSession();
    if (sessionData.session?.user?.id) {
      this.userId = sessionData.session.user.id;
      return { client, userId: this.userId };
    }

    const { data, error } = await client.auth.signInAnonymously();
    if (error || !data.user?.id) {
      throw new Error(
        error?.message ?? 'Could not initialize anonymous session. Confirm Anonymous Sign-Ins are enabled in Supabase Auth.'
      );
    }
    this.userId = data.user.id;
    return { client, userId: this.userId };
  }

  private clearTimers(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.queuePollTimer) {
      clearInterval(this.queuePollTimer);
      this.queuePollTimer = null;
    }
    if (this.connectTimeoutTimer) {
      clearTimeout(this.connectTimeoutTimer);
      this.connectTimeoutTimer = null;
    }
    if (this.reconnectGraceTimer) {
      clearTimeout(this.reconnectGraceTimer);
      this.reconnectGraceTimer = null;
    }
  }

  private async teardownRealtime(): Promise<void> {
    const client = getSupabaseClient();
    const channels = [this.queueChannel, this.matchChannel, this.signalChannel].filter(
      Boolean
    ) as RealtimeChannel[];
    this.queueChannel = null;
    this.matchChannel = null;
    this.signalChannel = null;

    if (client) {
      await Promise.all(
        channels.map((ch) =>
          client.removeChannel(ch).catch(() => undefined)
        )
      );
    }
  }

  private teardownPeerConnection(): void {
    if (this.dataChannel) {
      try {
        this.dataChannel.onopen = null;
        this.dataChannel.onmessage = null;
        this.dataChannel.onclose = null;
        this.dataChannel.onerror = null;
        this.dataChannel.close();
      } catch {
        // Ignore already-closed channel
      }
      this.dataChannel = null;
    }

    if (this.peerConnection) {
      try {
        this.peerConnection.onicecandidate = null;
        this.peerConnection.ondatachannel = null;
        this.peerConnection.onconnectionstatechange = null;
        this.peerConnection.oniceconnectionstatechange = null;
        this.peerConnection.close();
      } catch {
        // Ignore already-closed peer connection
      }
      this.peerConnection = null;
    }

    this.pendingIceCandidates = [];
    this.processedSignalIds.clear();
    this.seenMessageIds.clear();
    this.makingOffer = false;
    this.initialOfferSent = false;
    this.outboundMsgLimiter.reset();
    this.inboundMsgLimiter.reset();
    this.typingLimiter.reset();
  }

  private startHeartbeat(): void {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = setInterval(() => {
      const client = getSupabaseClient();
      if (!client || !this.userId) return;
      void client
        .rpc('heartbeat_session', { p_match_id: this.activeMatch?.sessionId ?? null })
        .then(undefined, () => undefined);
    }, HEARTBEAT_INTERVAL_MS);
  }

  async startSearch(callbacks: MatchmakingCallbacks): Promise<void> {
    this.callbacks = callbacks;
    this.clearTimers();
    this.teardownPeerConnection();
    await this.teardownRealtime();
    this.activeMatch = null;
    callbacks.onTypingChange(false);

    if (!this.isConfigured) {
      this.setStatus(
        'failed',
        'Supabase environment variables are missing. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable live matching.'
      );
      return;
    }

    this.setStatus('searching');

    try {
      const { client, userId } = await this.ensureAnonymousSession();
      this.startHeartbeat();

      const { data, error } = await client.rpc('join_match_queue');
      if (error) {
        throw new Error(error.message);
      }

      const result = data as MatchRpcResponse;
      if (
        result.status === 'matched' &&
        result.match_id &&
        result.role &&
        result.stranger_label &&
        result.started_at
      ) {
        await this.enterMatch(client, {
          sessionId: result.match_id,
          role: result.role,
          strangerId: result.stranger_label,
          startedAt: result.started_at,
          expiresAt: result.expires_at,
        });
        return;
      }

      // Subscribe for instant match creation when another user pairs with us
      this.queueChannel = client
        .channel(`queue_match_${userId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'matches',
            filter: `participant_a=eq.${userId}`,
          },
          () => {
            void this.checkForAssignedMatch();
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'matches',
            filter: `participant_b=eq.${userId}`,
          },
          () => {
            void this.checkForAssignedMatch();
          }
        )
        .subscribe();

      // Lightweight safety poll in case a mobile tab drops a Realtime event
      this.queuePollTimer = setInterval(() => {
        void this.checkForAssignedMatch();
      }, QUEUE_FALLBACK_POLL_MS);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to enter matchmaking queue.';
      this.clearTimers();
      this.setStatus('failed', message);
      this.callbacks?.onError(message);
    }
  }

  private async checkForAssignedMatch(): Promise<void> {
    if (this.activeMatch || this.status !== 'searching') return;
    const client = getSupabaseClient();
    if (!client) return;

    try {
      const { data, error } = await client.rpc('get_current_match');
      if (error || !data) return;
      const match = data as {
        match_id: string;
        role: MatchRole;
        stranger_label: string;
        started_at: string;
        expires_at?: string;
      };
      if (match.match_id && !this.activeMatch) {
        await this.enterMatch(client, {
          sessionId: match.match_id,
          role: match.role,
          strangerId: match.stranger_label,
          startedAt: match.started_at,
          expiresAt: match.expires_at,
        });
      }
    } catch {
      // Next poll/event will retry silently
    }
  }

  private async enterMatch(
    client: SupabaseClient,
    session: MatchSessionInfo
  ): Promise<void> {
    if (this.queuePollTimer) {
      clearInterval(this.queuePollTimer);
      this.queuePollTimer = null;
    }
    if (this.queueChannel) {
      await client.removeChannel(this.queueChannel).catch(() => undefined);
      this.queueChannel = null;
    }

    this.activeMatch = session;
    this.recentMatchId = session.sessionId;
    this.callbacks?.onMatchFound(session);
    this.setStatus('match_found');

    await this.setupWebRTC(client, session);
  }

  private async setupWebRTC(
    client: SupabaseClient,
    session: MatchSessionInfo
  ): Promise<void> {
    this.teardownPeerConnection();
    this.setStatus('connecting');

    // Monitor match ending (peer left, blocked, next, expired)
    this.matchChannel = client
      .channel(`match_state_${session.sessionId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'matches',
          filter: `id=eq.${session.sessionId}`,
        },
        (payload) => {
          const updated = payload.new as { status?: string; end_reason?: string };
          if (updated?.status === 'ended' && this.activeMatch?.sessionId === session.sessionId) {
            this.handleRemoteMatchEnded(updated.end_reason);
          }
        }
      )
      .subscribe();

    // Load ICE servers (prefers authenticated Edge Function with TURN secrets)
    const iceConfig = await loadIceConfig(client);
    this.turnConfigured = iceConfig.turnConfigured;
    this.callbacks?.onTurnStatusChange?.(this.turnConfigured);

    const pc = new RTCPeerConnection({
      iceServers: iceConfig.iceServers,
      iceCandidatePoolSize: 4,
    });
    this.peerConnection = pc;

    // Connection watchdog so stalled NAT negotiation shows actionable recovery
    this.connectTimeoutTimer = setTimeout(() => {
      if (this.status === 'connecting' || this.status === 'match_found') {
        const hint = this.turnConfigured
          ? 'Direct peer connection timed out. Please try a new stranger.'
          : 'Direct peer connection timed out. Restrictive Wi-Fi or mobile networks often require a TURN relay configured.';
        this.setStatus('failed', hint);
        this.callbacks?.onError(hint);
      }
    }, CONNECT_TIMEOUT_MS);

    pc.onicecandidate = (event) => {
      if (!event.candidate || !this.activeMatch) return;
      void this.sendSignal(
        this.activeMatch.sessionId,
        'ice_candidate',
        event.candidate.toJSON() as unknown as Record<string, unknown>
      );
    };

    pc.onconnectionstatechange = () => {
      if (!this.activeMatch || this.activeMatch.sessionId !== session.sessionId) return;
      switch (pc.connectionState) {
        case 'connected':
          if (this.connectTimeoutTimer) {
            clearTimeout(this.connectTimeoutTimer);
            this.connectTimeoutTimer = null;
          }
          if (this.reconnectGraceTimer) {
            clearTimeout(this.reconnectGraceTimer);
            this.reconnectGraceTimer = null;
          }
          if (this.status === 'reconnecting' && this.dataChannel?.readyState === 'open') {
            this.setStatus('connected');
          }
          break;
        case 'disconnected':
          this.setStatus('reconnecting');
          this.callbacks?.onTypingChange(false);
          if (!this.reconnectGraceTimer) {
            this.reconnectGraceTimer = setTimeout(() => {
              if (this.status === 'reconnecting') {
                const msg = 'Connection lost and could not be restored automatically.';
                this.setStatus('failed', msg);
                this.callbacks?.onError(msg);
              }
            }, RECONNECT_GRACE_MS);
            if (session.role === 'offerer') {
              void this.attemptIceRestart();
            }
          }
          break;
        case 'failed': {
          if (this.connectTimeoutTimer) {
            clearTimeout(this.connectTimeoutTimer);
            this.connectTimeoutTimer = null;
          }
          const msg = this.turnConfigured
            ? 'Peer-to-peer connection failed. You can retry or match with another stranger.'
            : 'Peer-to-peer connection failed on this network. Adding TURN relay credentials enables connections through strict firewalls.';
          this.setStatus('failed', msg);
          this.callbacks?.onError(msg);
          break;
        }
        default:
          break;
      }
    };

    if (session.role === 'offerer') {
      const channel = pc.createDataChannel('stranger-chat', { ordered: true });
      this.attachDataChannel(channel);
    } else {
      pc.ondatachannel = (event) => {
        if (event.channel.label === 'stranger-chat') {
          this.attachDataChannel(event.channel);
        }
      };
    }

    // Subscribe to authorized incoming signals for this match
    this.signalChannel = client
      .channel(`signals_${session.sessionId}_${this.userId ?? 'anon'}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'webrtc_signals',
          filter: `match_id=eq.${session.sessionId}`,
        },
        (payload) => {
          const row = payload.new as {
            id?: number;
            recipient_id?: string;
            signal_type?: string;
            payload?: unknown;
          };
          if (row.recipient_id !== this.userId) return;
          void this.handleIncomingSignal(row);
        }
      )
      .subscribe(async (subStatus) => {
        if (subStatus !== 'SUBSCRIBED') return;

        // Fetch any signals that arrived right before subscription finished
        await this.drainExistingSignals(client, session.sessionId);

        if (session.role === 'offerer' && !this.initialOfferSent) {
          this.initialOfferSent = true;
          await this.createAndSendOffer(session.sessionId);
        }
      });
  }

  private attachDataChannel(channel: RTCDataChannel): void {
    this.dataChannel = channel;

    channel.onopen = () => {
      if (this.connectTimeoutTimer) {
        clearTimeout(this.connectTimeoutTimer);
        this.connectTimeoutTimer = null;
      }
      if (this.reconnectGraceTimer) {
        clearTimeout(this.reconnectGraceTimer);
        this.reconnectGraceTimer = null;
      }
      this.setStatus('connected');
    };

    channel.onmessage = (event) => {
      const frame = parseDataChannelFrame(event.data);
      if (!frame) return;

      if (frame.type === 'leave') {
        this.handleRemoteMatchEnded('left');
        return;
      }

      if (frame.type === 'typing') {
        this.callbacks?.onTypingChange(frame.isTyping);
        return;
      }

      if (frame.type === 'chat') {
        if (!this.inboundMsgLimiter.allow()) return;
        if (this.seenMessageIds.has(frame.id)) return;
        this.seenMessageIds.add(frame.id);
        this.callbacks?.onTypingChange(false);

        this.callbacks?.onMessageReceived({
          id: frame.id,
          sender: 'stranger',
          content: frame.content,
          timestamp: frame.sentAt,
          deliveryStatus: 'sent',
        });
      }
    };

    channel.onclose = () => {
      if (this.status === 'connected') {
        this.handleRemoteMatchEnded('left');
      }
    };

    channel.onerror = () => {
      if (this.status === 'connected') {
        this.setStatus('reconnecting');
      }
    };
  }

  private async drainExistingSignals(
    client: SupabaseClient,
    matchId: string
  ): Promise<void> {
    const { data } = await client
      .from('webrtc_signals')
      .select('id, recipient_id, signal_type, payload')
      .eq('match_id', matchId)
      .order('id', { ascending: true });

    if (!Array.isArray(data)) return;
    for (const row of data) {
      await this.handleIncomingSignal(row);
    }
  }

  private async createAndSendOffer(matchId: string): Promise<void> {
    const pc = this.peerConnection;
    if (!pc || this.makingOffer) return;

    try {
      this.makingOffer = true;
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (pc.localDescription) {
        await this.sendSignal(matchId, 'offer', {
          type: pc.localDescription.type,
          sdp: pc.localDescription.sdp,
        });
      }
    } catch {
      this.setStatus('failed', 'Failed to prepare WebRTC connection offer.');
    } finally {
      this.makingOffer = false;
    }
  }

  private async attemptIceRestart(): Promise<void> {
    const pc = this.peerConnection;
    const matchId = this.activeMatch?.sessionId;
    if (!pc || !matchId || this.makingOffer) return;

    try {
      this.makingOffer = true;
      const offer = await pc.createOffer({ iceRestart: true });
      await pc.setLocalDescription(offer);
      if (pc.localDescription) {
        await this.sendSignal(matchId, 'offer', {
          type: pc.localDescription.type,
          sdp: pc.localDescription.sdp,
        });
      }
    } catch {
      // Grace timer handles persistent failure
    } finally {
      this.makingOffer = false;
    }
  }

  private async sendSignal(
    matchId: string,
    signalType: 'offer' | 'answer' | 'ice_candidate',
    payload: Record<string, unknown>
  ): Promise<void> {
    const client = getSupabaseClient();
    if (!client || !validateSignalPayload(signalType, payload)) return;

    const { error } = await client.rpc('send_webrtc_signal', {
      p_match_id: matchId,
      p_signal_type: signalType,
      p_payload: payload,
    });

    if (error && this.status === 'connecting') {
      this.setStatus('failed', error.message);
    }
  }

  private async handleIncomingSignal(row: {
    id?: number;
    signal_type?: string;
    payload?: unknown;
  }): Promise<void> {
    const pc = this.peerConnection;
    const matchId = this.activeMatch?.sessionId;
    if (!pc || !matchId) return;

    if (typeof row.id === 'number') {
      if (this.processedSignalIds.has(row.id)) return;
      this.processedSignalIds.add(row.id);
    }

    if (!validateSignalPayload(row.signal_type, row.payload)) return;

    try {
      if (row.signal_type === 'offer') {
        await pc.setRemoteDescription(
          new RTCSessionDescription(row.payload as unknown as RTCSessionDescriptionInit)
        );
        await this.flushPendingIceCandidates(pc);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (pc.localDescription) {
          await this.sendSignal(matchId, 'answer', {
            type: pc.localDescription.type,
            sdp: pc.localDescription.sdp,
          });
        }
      } else if (row.signal_type === 'answer') {
        if (pc.signalingState !== 'have-local-offer') return;
        await pc.setRemoteDescription(
          new RTCSessionDescription(row.payload as unknown as RTCSessionDescriptionInit)
        );
        await this.flushPendingIceCandidates(pc);
      } else if (row.signal_type === 'ice_candidate') {
        const candidate = row.payload as unknown as RTCIceCandidateInit;
        if (!pc.remoteDescription) {
          this.pendingIceCandidates.push(candidate);
        } else {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        }
      }
    } catch {
      // Ignore stale/out-of-order signaling frames gracefully
    }
  }

  private async flushPendingIceCandidates(pc: RTCPeerConnection): Promise<void> {
    if (this.pendingIceCandidates.length === 0) return;
    const queued = [...this.pendingIceCandidates];
    this.pendingIceCandidates = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale candidate
      }
    }
  }

  private handleRemoteMatchEnded(reason?: string): void {
    if (!this.activeMatch && this.status === 'cancelled') return;

    const matchId = this.activeMatch?.sessionId;
    if (matchId) this.recentMatchId = matchId;
    this.activeMatch = null;
    this.clearTimers();
    this.teardownPeerConnection();
    void this.teardownRealtime();

    const text =
      reason === 'blocked'
        ? 'This conversation has ended.'
        : 'Your match left the conversation.';
    this.status = 'cancelled';
    this.callbacks?.onTypingChange(false);
    this.callbacks?.onPartnerDisconnected(text);
  }

  async sendMessage(content: string, clientToken: string): Promise<ChatMessage> {
    const validated = validateOutboundMessage(content);
    if (!validated.ok) {
      throw new Error(validated.error);
    }

    if (!this.dataChannel || this.dataChannel.readyState !== 'open') {
      throw new Error('Peer connection is not open yet.');
    }

    if (!this.outboundMsgLimiter.allow()) {
      throw new Error('You are sending messages too quickly. Please pause for a moment.');
    }

    const id = generateId('msg');
    const sentAt = new Date().toISOString();
    const frame = JSON.stringify({
      type: 'chat',
      id,
      content: validated.text,
      sentAt,
    });

    this.dataChannel.send(frame);
    this.seenMessageIds.add(id);

    return {
      id,
      sender: 'self',
      content: validated.text,
      timestamp: sentAt,
      deliveryStatus: 'sent',
      clientToken,
    };
  }

  sendTyping(isTyping: boolean): void {
    if (!this.dataChannel || this.dataChannel.readyState !== 'open') return;
    if (!this.typingLimiter.allow()) return;
    try {
      this.dataChannel.send(JSON.stringify({ type: 'typing', isTyping }));
    } catch {
      // Non-critical frame
    }
  }

  async cancelSearch(): Promise<void> {
    this.clearTimers();
    this.teardownPeerConnection();
    await this.teardownRealtime();

    const client = getSupabaseClient();
    if (client && this.userId) {
      await client.rpc('leave_match_queue').then(undefined, () => undefined);
    }

    this.activeMatch = null;
    this.callbacks?.onTypingChange(false);
    this.setStatus('cancelled');
  }

  async leaveChat(): Promise<void> {
    if (this.dataChannel?.readyState === 'open') {
      try {
        this.dataChannel.send(JSON.stringify({ type: 'leave' }));
      } catch {
        // Proceed with teardown
      }
    }

    const matchId = this.activeMatch?.sessionId;
    this.activeMatch = null;
    this.clearTimers();
    this.teardownPeerConnection();
    await this.teardownRealtime();

    const client = getSupabaseClient();
    if (client && this.userId) {
      if (matchId) {
        await client
          .rpc('end_match_session', { p_match_id: matchId, p_reason: 'left' })
          .then(undefined, () => undefined);
      } else {
        await client.rpc('leave_match_queue').then(undefined, () => undefined);
      }
    }

    this.callbacks?.onTypingChange(false);
    this.setStatus('idle');
  }

  async nextStranger(callbacks: MatchmakingCallbacks): Promise<void> {
    this.callbacks = callbacks;
    if (this.dataChannel?.readyState === 'open') {
      try {
        this.dataChannel.send(JSON.stringify({ type: 'leave' }));
      } catch {
        // Proceed with closing match
      }
    }

    const previousMatchId = this.activeMatch?.sessionId;
    this.activeMatch = null;
    this.clearTimers();
    this.teardownPeerConnection();
    await this.teardownRealtime();

    const client = getSupabaseClient();
    if (client && this.userId && previousMatchId) {
      await client
        .rpc('end_match_session', { p_match_id: previousMatchId, p_reason: 'next' })
        .then(undefined, () => undefined);
    }

    await this.startSearch(callbacks);
  }

  async retryConnection(callbacks: MatchmakingCallbacks): Promise<void> {
    this.callbacks = callbacks;
    if (this.activeMatch && this.peerConnection && this.activeMatch.role === 'offerer') {
      this.setStatus('reconnecting');
      await this.attemptIceRestart();
      return;
    }
    await this.nextStranger(callbacks);
  }

  async blockPeer(): Promise<void> {
    const matchId = this.activeMatch?.sessionId ?? this.recentMatchId;
    if (!matchId) {
      throw new Error('No recent stranger to block.');
    }

    if (this.dataChannel?.readyState === 'open') {
      try {
        this.dataChannel.send(JSON.stringify({ type: 'leave' }));
      } catch {
        // Proceed with blocking
      }
    }

    const client = this.getClient();
    const { error } = await client.rpc('block_current_peer', {
      p_match_id: matchId,
    });

    if (error) {
      throw new Error(error.message);
    }

    this.activeMatch = null;
    this.clearTimers();
    this.teardownPeerConnection();
    await this.teardownRealtime();
    this.callbacks?.onTypingChange(false);
    this.setStatus('idle');
  }

  async submitReport(payload: ReportPayload): Promise<void> {
    const matchId = payload.matchId || this.activeMatch?.sessionId || this.recentMatchId;
    if (!matchId) {
      throw new Error('No match session found for this report.');
    }

    const client = this.getClient();
    const safeEvidence = buildConsentedEvidence(
      payload.includeEvidence,
      payload.evidenceMessages
    );

    const { error } = await client.rpc('submit_safety_report', {
      p_match_id: matchId,
      p_reason: payload.reason,
      p_details: payload.details.trim().slice(0, PROTOCOL_LIMITS.maxReportDetailsChars),
      p_include_evidence: Boolean(payload.includeEvidence && safeEvidence),
      p_evidence_messages: safeEvidence,
    });

    if (error) {
      throw new Error(error.message);
    }
  }

  dispose(): void {
    this.clearTimers();
    this.teardownPeerConnection();
    void this.teardownRealtime();
    this.callbacks = null;
  }
}

export const matchmakingService: MatchmakingService =
  new SupabaseWebRTCMatchmakingService();
