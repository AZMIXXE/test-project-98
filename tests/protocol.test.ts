import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildConsentedEvidence,
  parseDataChannelFrame,
  PROTOCOL_LIMITS,
  SlidingWindowRateLimiter,
  validateOutboundMessage,
  validateSignalPayload,
} from '../src/utils/protocol';

describe('WebRTC DataChannel protocol & security guards', () => {
  it('accepts valid messages and normalizes CRLF line endings', () => {
    const res = validateOutboundMessage('  Hello\r\nworld  ');
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.text, 'Hello\nworld');
    }
  });

  it('rejects empty, whitespace-only, and oversized messages', () => {
    assert.equal(validateOutboundMessage('').ok, false);
    assert.equal(validateOutboundMessage('   \n\t  ').ok, false);
    assert.equal(
      validateOutboundMessage('a'.repeat(PROTOCOL_LIMITS.maxMessageChars + 1)).ok,
      false
    );
  });

  it('parses valid chat, typing, and leave frames', () => {
    const chatFrame = parseDataChannelFrame(
      JSON.stringify({
        type: 'chat',
        id: 'msg_12345',
        content: 'Hey there',
        sentAt: '2026-12-23T21:00:00.000Z',
      })
    );
    assert.deepEqual(chatFrame, {
      type: 'chat',
      id: 'msg_12345',
      content: 'Hey there',
      sentAt: '2026-12-23T21:00:00.000Z',
    });

    assert.deepEqual(parseDataChannelFrame(JSON.stringify({ type: 'typing', isTyping: true })), {
      type: 'typing',
      isTyping: true,
    });
    assert.deepEqual(parseDataChannelFrame(JSON.stringify({ type: 'leave' })), {
      type: 'leave',
    });
  });

  it('rejects malformed, oversized, or unexpected DataChannel payloads', () => {
    assert.equal(parseDataChannelFrame('not json'), null);
    assert.equal(parseDataChannelFrame(12345), null);
    assert.equal(parseDataChannelFrame(JSON.stringify([])), null);
    assert.equal(parseDataChannelFrame(JSON.stringify({ type: 'admin_override' })), null);
    assert.equal(
      parseDataChannelFrame(
        JSON.stringify({
          type: 'chat',
          id: 'x',
          content: 'too short id',
          sentAt: '2026-12-23T21:00:00.000Z',
        })
      ),
      null
    );
    assert.equal(
      parseDataChannelFrame('x'.repeat(PROTOCOL_LIMITS.maxFrameBytes + 10)),
      null
    );
  });

  it('validates SDP offer, answer, and ICE candidate payloads', () => {
    assert.equal(
      validateSignalPayload('offer', { type: 'offer', sdp: 'v=0\r\no=- 1 1 IN IP4 0.0.0.0' }),
      true
    );
    assert.equal(
      validateSignalPayload('answer', { type: 'answer', sdp: 'v=0\r\no=- 2 2 IN IP4 0.0.0.0' }),
      true
    );
    assert.equal(
      validateSignalPayload('ice_candidate', { candidate: 'candidate:1 1 UDP 2122252543 ...' }),
      true
    );

    // Rejects mismatched or oversized payloads
    assert.equal(
      validateSignalPayload('offer', { type: 'answer', sdp: 'v=0...' }),
      false
    );
    assert.equal(
      validateSignalPayload('unknown', { type: 'offer', sdp: 'v=0...' }),
      false
    );
    assert.equal(
      validateSignalPayload('offer', {
        type: 'offer',
        sdp: 'a'.repeat(PROTOCOL_LIMITS.maxSignalBytes + 100),
      }),
      false
    );
  });

  it('enforces sliding-window rate limiting and recovers after window passes', () => {
    const limiter = new SlidingWindowRateLimiter(3, 1000);
    assert.equal(limiter.allow(0), true);
    assert.equal(limiter.allow(200), true);
    assert.equal(limiter.allow(400), true);
    assert.equal(limiter.allow(500), false);
    // After 1000ms elapses from t=0, one slot frees up
    assert.equal(limiter.allow(1001), true);
  });

  it('never includes report evidence without explicit user consent and caps count', () => {
    const sample = Array.from({ length: 8 }, (_, idx) => ({
      sender: 'stranger' as const,
      content: `Message ${idx + 1}`,
      timestamp: '2026-12-23T21:00:00.000Z',
    }));

    assert.equal(buildConsentedEvidence(false, sample), null);
    assert.equal(buildConsentedEvidence(true, []), null);

    const consented = buildConsentedEvidence(true, sample);
    assert.ok(consented);
    assert.equal(consented.length, PROTOCOL_LIMITS.maxEvidenceMessages);
    assert.equal(consented[0].content, 'Message 4');
    assert.equal(consented[4].content, 'Message 8');
  });
});
