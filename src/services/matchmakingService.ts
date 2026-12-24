import type {
  ChatMessage,
  MatchmakingCallbacks,
  ReportPayload,
} from '@/src/types/chat';

/**
 * Production contract for anonymous matchmaking, signaling, WebRTC messaging,
 * blocking, and safety reporting.
 */
export interface MatchmakingService {
  readonly isConfigured: boolean;
  startSearch(callbacks: MatchmakingCallbacks): Promise<void>;
  cancelSearch(): Promise<void>;
  sendMessage(content: string, clientToken: string): Promise<ChatMessage>;
  sendTyping(isTyping: boolean): void;
  leaveChat(): Promise<void>;
  nextStranger(callbacks: MatchmakingCallbacks): Promise<void>;
  retryConnection(callbacks: MatchmakingCallbacks): Promise<void>;
  blockPeer(): Promise<void>;
  submitReport(payload: ReportPayload): Promise<void>;
  dispose(): void;
}
