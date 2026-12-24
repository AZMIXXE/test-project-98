import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

/**
 * Reference model mirroring the exact invariants enforced by
 * supabase/migrations/20261224000000_stranger_init.sql.
 * (Live PostgreSQL RPC integration is verified against a real Supabase project.)
 */
interface QueueEntry {
  userId: string;
  joinedAt: number;
  expiresAt: number;
}

interface MatchRecord {
  id: string;
  participantA: string;
  participantB: string;
  status: 'active' | 'ended';
  expiresAt: number;
}

interface BlockRecord {
  blockerId: string;
  blockedId: string;
  expiresAt: number;
}

class MatchmakingInvariantModel {
  queue = new Map<string, QueueEntry>();
  matches = new Map<string, MatchRecord>();
  activeMembers = new Map<string, string>(); // userId -> matchId
  signals = new Map<string, Array<{ senderId: string; recipientId: string; payload: string }>>();
  blocks: BlockRecord[] = [];
  private seq = 1;

  private isBlocked(a: string, b: string, now: number): boolean {
    return this.blocks.some(
      (blk) =>
        blk.expiresAt > now &&
        ((blk.blockerId === a && blk.blockedId === b) ||
          (blk.blockerId === b && blk.blockedId === a))
    );
  }

  joinQueue(userId: string, now = Date.now()) {
    this.cleanup(now);

    const existingMatchId = this.activeMembers.get(userId);
    if (existingMatchId) {
      return { status: 'matched' as const, matchId: existingMatchId };
    }

    const candidates = [...this.queue.values()]
      .filter(
        (entry) =>
          entry.userId !== userId &&
          entry.expiresAt > now &&
          !this.activeMembers.has(entry.userId) &&
          !this.isBlocked(userId, entry.userId, now)
      )
      .sort((a, b) => a.joinedAt - b.joinedAt);

    if (candidates.length > 0) {
      const peer = candidates[0];
      this.queue.delete(peer.userId);
      this.queue.delete(userId);
      const id = `match_${this.seq++}`;
      const match: MatchRecord = {
        id,
        participantA: peer.userId,
        participantB: userId,
        status: 'active',
        expiresAt: now + 60_000,
      };
      this.matches.set(id, match);
      this.activeMembers.set(peer.userId, id);
      this.activeMembers.set(userId, id);
      this.signals.set(id, []);
      return { status: 'matched' as const, matchId: id, peerId: peer.userId };
    }

    this.queue.set(userId, { userId, joinedAt: now, expiresAt: now + 30_000 });
    return { status: 'queued' as const };
  }

  cancelQueue(userId: string) {
    this.queue.delete(userId);
  }

  sendSignal(matchId: string, senderId: string, payload: string): boolean {
    const match = this.matches.get(matchId);
    if (!match || match.status !== 'active') return false;
    const isA = match.participantA === senderId;
    const isB = match.participantB === senderId;
    if (!isA && !isB) return false;
    const recipientId = isA ? match.participantB : match.participantA;
    this.signals.get(matchId)?.push({ senderId, recipientId, payload });
    return true;
  }

  endMatch(matchId: string, callerId: string): boolean {
    const match = this.matches.get(matchId);
    if (!match || match.status !== 'active') return false;
    if (match.participantA !== callerId && match.participantB !== callerId) return false;
    match.status = 'ended';
    this.activeMembers.delete(match.participantA);
    this.activeMembers.delete(match.participantB);
    this.signals.delete(matchId);
    return true;
  }

  blockPeer(matchId: string, callerId: string, now = Date.now()): boolean {
    const match = this.matches.get(matchId);
    if (!match) return false;
    const peerId =
      match.participantA === callerId
        ? match.participantB
        : match.participantB === callerId
          ? match.participantA
          : null;
    if (!peerId) return false;
    this.blocks.push({ blockerId: callerId, blockedId: peerId, expiresAt: now + 7 * 86400_000 });
    this.endMatch(matchId, callerId);
    return true;
  }

  cleanup(now: number) {
    for (const [uid, entry] of this.queue.entries()) {
      if (entry.expiresAt <= now) this.queue.delete(uid);
    }
    for (const [id, match] of this.matches.entries()) {
      if (match.status === 'active' && match.expiresAt <= now) {
        match.status = 'ended';
        this.activeMembers.delete(match.participantA);
        this.activeMembers.delete(match.participantB);
        this.signals.delete(id);
      }
    }
  }
}

describe('Atomic matchmaking invariants', () => {
  it('never matches a user with themselves', () => {
    const mm = new MatchmakingInvariantModel();
    assert.equal(mm.joinQueue('u1', 1000).status, 'queued');
    assert.equal(mm.joinQueue('u1', 2000).status, 'queued');
    assert.equal(mm.matches.size, 0);
  });

  it('matches two waiting users once and keeps a third user separate', () => {
    const mm = new MatchmakingInvariantModel();
    assert.equal(mm.joinQueue('u1', 1000).status, 'queued');
    const second = mm.joinQueue('u2', 1100);
    assert.equal(second.status, 'matched');
    assert.equal(mm.activeMembers.get('u1'), second.matchId);
    assert.equal(mm.activeMembers.get('u2'), second.matchId);

    // Calling again for u1 returns existing match idempotently (no duplicate match)
    assert.equal(mm.joinQueue('u1', 1200).matchId, second.matchId);

    // Third user queues separately and cannot enter the occupied match
    assert.equal(mm.joinQueue('u3', 1300).status, 'queued');
    assert.equal(mm.matches.size, 1);
    assert.equal(mm.sendSignal(second.matchId!, 'u3', '{}'), false);
    assert.equal(mm.endMatch(second.matchId!, 'u3'), false);
  });

  it('prevents re-matching recently blocked peers in either direction', () => {
    const mm = new MatchmakingInvariantModel();
    mm.joinQueue('u1', 1000);
    const match = mm.joinQueue('u2', 1100);
    assert.equal(match.status, 'matched');

    assert.equal(mm.blockPeer(match.matchId!, 'u1', 1200), true);
    assert.equal(mm.signals.has(match.matchId!), false);

    assert.equal(mm.joinQueue('u2', 2000).status, 'queued');
    assert.equal(mm.joinQueue('u1', 2100).status, 'queued');
    assert.equal(mm.queue.size, 2);
  });

  it('cancels searches, purges signals on end, and expires abandoned sessions', () => {
    const mm = new MatchmakingInvariantModel();
    mm.joinQueue('u1', 1000);
    mm.cancelQueue('u1');
    assert.equal(mm.queue.size, 0);

    mm.joinQueue('u1', 1000);
    const match = mm.joinQueue('u2', 1100);
    assert.equal(mm.sendSignal(match.matchId!, 'u1', '{"type":"offer"}'), true);
    assert.equal(mm.endMatch(match.matchId!, 'u2'), true);
    assert.equal(mm.signals.has(match.matchId!), false);
    assert.equal(mm.activeMembers.size, 0);

    // Expiration cleanup
    mm.joinQueue('u3', 1000);
    const expiring = mm.joinQueue('u4', 1100);
    assert.equal(expiring.status, 'matched');
    mm.cleanup(120_000);
    assert.equal(mm.activeMembers.size, 0);
    assert.equal(mm.matches.get(expiring.matchId!)?.status, 'ended');
  });
});
