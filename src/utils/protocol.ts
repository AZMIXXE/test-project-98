import type { ReportEvidenceItem } from '@/src/types/chat';

export const PROTOCOL_LIMITS = {
  maxMessageChars: 1000,
  maxFrameBytes: 16384,
  maxSignalBytes: 16384,
  maxMessagesPerWindow: 15,
  messageWindowMs: 10_000,
  maxTypingFramesPerWindow: 8,
  typingWindowMs: 5_000,
  maxEvidenceMessages: 5,
  maxEvidenceBytes: 8192,
  maxReportDetailsChars: 500,
} as const;

export type DataChannelFrame =
  | {
      type: 'chat';
      id: string;
      content: string;
      sentAt: string;
    }
  | {
      type: 'typing';
      isTyping: boolean;
    }
  | {
      type: 'leave';
    };

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function validateOutboundMessage(rawInput: string): {
  ok: true;
  text: string;
} | {
  ok: false;
  error: string;
} {
  const normalized = rawInput.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { ok: false, error: 'Message cannot be empty.' };
  }
  if (normalized.length > PROTOCOL_LIMITS.maxMessageChars) {
    return {
      ok: false,
      error: `Messages are limited to ${PROTOCOL_LIMITS.maxMessageChars} characters.`,
    };
  }
  if (utf8ByteLength(normalized) > PROTOCOL_LIMITS.maxFrameBytes - 512) {
    return { ok: false, error: 'Message exceeds maximum allowed size.' };
  }
  return { ok: true, text: normalized };
}

export function parseDataChannelFrame(raw: unknown): DataChannelFrame | null {
  if (typeof raw !== 'string') return null;
  if (utf8ByteLength(raw) > PROTOCOL_LIMITS.maxFrameBytes) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const record = parsed as Record<string, unknown>;

  if (record.type === 'leave') {
    return { type: 'leave' };
  }

  if (record.type === 'typing' && typeof record.isTyping === 'boolean') {
    return { type: 'typing', isTyping: record.isTyping };
  }

  if (record.type === 'chat') {
    if (
      typeof record.id !== 'string' ||
      record.id.length < 4 ||
      record.id.length > 120 ||
      typeof record.content !== 'string' ||
      typeof record.sentAt !== 'string'
    ) {
      return null;
    }

    const validated = validateOutboundMessage(record.content);
    if (!validated.ok) return null;

    const timestampMs = Date.parse(record.sentAt);
    const safeSentAt = Number.isFinite(timestampMs)
      ? new Date(timestampMs).toISOString()
      : new Date().toISOString();

    return {
      type: 'chat',
      id: record.id,
      content: validated.text,
      sentAt: safeSentAt,
    };
  }

  return null;
}

export function validateSignalPayload(
  signalType: unknown,
  payload: unknown
): payload is Record<string, unknown> {
  if (
    signalType !== 'offer' &&
    signalType !== 'answer' &&
    signalType !== 'ice_candidate'
  ) {
    return false;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return false;
  }
  try {
    const encoded = JSON.stringify(payload);
    if (utf8ByteLength(encoded) > PROTOCOL_LIMITS.maxSignalBytes) {
      return false;
    }
  } catch {
    return false;
  }

  const obj = payload as Record<string, unknown>;
  if (signalType === 'offer' || signalType === 'answer') {
    return obj.type === signalType && typeof obj.sdp === 'string' && obj.sdp.length > 0;
  }
  return typeof obj.candidate === 'string';
}

export class SlidingWindowRateLimiter {
  private timestamps: number[] = [];

  constructor(
    private readonly maxEvents: number,
    private readonly windowMs: number
  ) {}

  allow(nowMs = Date.now()): boolean {
    const cutoff = nowMs - this.windowMs;
    this.timestamps = this.timestamps.filter((t) => t > cutoff);
    if (this.timestamps.length >= this.maxEvents) {
      return false;
    }
    this.timestamps.push(nowMs);
    return true;
  }

  reset(): void {
    this.timestamps = [];
  }
}

export function buildConsentedEvidence(
  includeEvidence: boolean,
  selected: ReadonlyArray<ReportEvidenceItem>
): ReportEvidenceItem[] | null {
  if (!includeEvidence || selected.length === 0) {
    return null;
  }

  const trimmed = selected
    .slice(-PROTOCOL_LIMITS.maxEvidenceMessages)
    .map((item) => ({
      sender: item.sender === 'self' ? 'self' as const : 'stranger' as const,
      content: item.content.slice(0, PROTOCOL_LIMITS.maxMessageChars),
      timestamp: item.timestamp,
    }));

  if (utf8ByteLength(JSON.stringify(trimmed)) > PROTOCOL_LIMITS.maxEvidenceBytes) {
    return trimmed.slice(-2);
  }
  return trimmed;
}
