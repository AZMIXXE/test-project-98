export type MatchStatus =
  | 'idle'
  | 'searching'
  | 'match_found'
  | 'connecting'
  | 'connected'
  | 'cancelled'
  | 'failed'
  | 'reconnecting';

export type MatchRole = 'offerer' | 'answerer';

export type MessageSender = 'self' | 'stranger' | 'system';

export type MessageDeliveryStatus = 'sending' | 'sent' | 'failed';

export interface ChatMessage {
  id: string;
  sender: MessageSender;
  content: string;
  timestamp: string;
  deliveryStatus: MessageDeliveryStatus;
  clientToken?: string;
}

export type ReportReason =
  | 'harassment'
  | 'spam'
  | 'inappropriate_content'
  | 'privacy_risk'
  | 'other';

export interface ReportEvidenceItem {
  sender: 'self' | 'stranger';
  content: string;
  timestamp: string;
}

export interface ReportPayload {
  matchId: string;
  strangerId: string;
  reason: ReportReason;
  details: string;
  includeEvidence: boolean;
  evidenceMessages: ReportEvidenceItem[];
  submittedAt: string;
}

export interface MatchSessionInfo {
  sessionId: string;
  strangerId: string;
  role: MatchRole;
  startedAt: string;
  expiresAt?: string;
}

export interface MatchmakingCallbacks {
  onStatusChange: (status: MatchStatus, message?: string) => void;
  onMatchFound: (session: MatchSessionInfo) => void;
  onMessageReceived: (message: ChatMessage) => void;
  onTypingChange: (isTyping: boolean) => void;
  onPartnerDisconnected: (reason: string) => void;
  onTurnStatusChange?: (turnConfigured: boolean) => void;
  onError: (error: string) => void;
}
