import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { toast } from 'sonner';
import { APP_CONFIG } from '@/src/config/app';
import { matchmakingService } from '@/src/services/supabaseWebRTCService';
import type {
  ChatMessage,
  MatchmakingCallbacks,
  MatchSessionInfo,
  MatchStatus,
  ReportEvidenceItem,
  ReportReason,
} from '@/src/types/chat';
import { generateId } from '@/src/utils/format';
import { validateOutboundMessage } from '@/src/utils/protocol';

interface StrangerSessionContextValue {
  status: MatchStatus;
  session: MatchSessionInfo | null;
  messages: ChatMessage[];
  isPartnerTyping: boolean;
  isSending: boolean;
  partnerDisconnected: boolean;
  errorMessage: string | null;
  isConfigured: boolean;
  turnConfigured: boolean | null;
  guidelinesAccepted: boolean;
  isGuidelinesOpen: boolean;
  openGuidelinesOrStart: (onProceed: () => void) => void;
  acceptGuidelinesAndProceed: () => void;
  closeGuidelines: () => void;
  startSearch: () => void;
  cancelSearch: () => void;
  sendMessage: (rawText: string) => Promise<boolean>;
  sendTyping: (isTyping: boolean) => void;
  leaveChat: () => void;
  nextStranger: () => void;
  retryConnection: () => void;
  blockPeer: () => Promise<boolean>;
  submitReport: (payload: {
    reason: ReportReason;
    details: string;
    includeEvidence: boolean;
    evidenceMessages: ReportEvidenceItem[];
    blockAlso?: boolean;
  }) => Promise<boolean>;
}

const StrangerSessionContext = createContext<StrangerSessionContextValue | null>(null);

function readGuidelinesAcceptance(): boolean {
  try {
    return window.sessionStorage.getItem(APP_CONFIG.guidelinesStorageKey) === 'true';
  } catch {
    return false;
  }
}

function writeGuidelinesAcceptance(): void {
  try {
    window.sessionStorage.setItem(APP_CONFIG.guidelinesStorageKey, 'true');
  } catch {
    // Ignore storage unavailability in strict privacy contexts
  }
}

export function StrangerSessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<MatchStatus>('idle');
  const [session, setSession] = useState<MatchSessionInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isPartnerTyping, setIsPartnerTyping] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [partnerDisconnected, setPartnerDisconnected] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [turnConfigured, setTurnConfigured] = useState<boolean | null>(null);
  const [guidelinesAccepted, setGuidelinesAccepted] = useState<boolean>(() =>
    typeof window !== 'undefined' ? readGuidelinesAcceptance() : false
  );
  const [isGuidelinesOpen, setIsGuidelinesOpen] = useState(false);

  const pendingProceedRef = useRef<(() => void) | null>(null);
  const lastSubmissionRef = useRef<{ text: string; time: number } | null>(null);

  const getCallbacks = useCallback((): MatchmakingCallbacks => {
    return {
      onStatusChange: (nextStatus, message) => {
        setStatus(nextStatus);
        if (nextStatus === 'connected') {
          setErrorMessage(null);
          setPartnerDisconnected(false);
        }
        if (nextStatus === 'failed' && message) {
          setErrorMessage(message);
        }
        if (nextStatus === 'searching' || nextStatus === 'idle') {
          setErrorMessage(null);
          setPartnerDisconnected(false);
        }
      },
      onMatchFound: (nextSession) => {
        setSession(nextSession);
        setPartnerDisconnected(false);
        setErrorMessage(null);
        setMessages([
          {
            id: generateId('sys'),
            sender: 'system',
            content: `Connected with ${nextSession.strangerId}. Messages travel directly peer-to-peer and are never saved.`,
            timestamp: nextSession.startedAt,
            deliveryStatus: 'sent',
          },
        ]);
      },
      onMessageReceived: (incoming) => {
        setMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev;
          return [...prev, incoming];
        });
      },
      onTypingChange: (typing) => {
        setIsPartnerTyping(typing);
      },
      onPartnerDisconnected: (reason) => {
        setPartnerDisconnected(true);
        setIsPartnerTyping(false);
        setStatus('cancelled');
        setMessages((prev) => [
          ...prev,
          {
            id: generateId('sys'),
            sender: 'system',
            content: reason,
            timestamp: new Date().toISOString(),
            deliveryStatus: 'sent',
          },
        ]);
      },
      onTurnStatusChange: (enabled) => {
        setTurnConfigured(enabled);
      },
      onError: (err) => {
        setErrorMessage(err);
      },
    };
  }, []);

  useEffect(() => {
    return () => {
      matchmakingService.dispose();
    };
  }, []);

  const openGuidelinesOrStart = useCallback(
    (onProceed: () => void) => {
      if (guidelinesAccepted) {
        onProceed();
      } else {
        pendingProceedRef.current = onProceed;
        setIsGuidelinesOpen(true);
      }
    },
    [guidelinesAccepted]
  );

  const acceptGuidelinesAndProceed = useCallback(() => {
    setGuidelinesAccepted(true);
    writeGuidelinesAcceptance();
    setIsGuidelinesOpen(false);
    const proceed = pendingProceedRef.current;
    pendingProceedRef.current = null;
    proceed?.();
  }, []);

  const closeGuidelines = useCallback(() => {
    setIsGuidelinesOpen(false);
    pendingProceedRef.current = null;
  }, []);

  const startSearch = useCallback(() => {
    setMessages([]);
    setSession(null);
    setPartnerDisconnected(false);
    setErrorMessage(null);
    setIsPartnerTyping(false);
    setTurnConfigured(null);
    void matchmakingService.startSearch(getCallbacks());
  }, [getCallbacks]);

  const cancelSearch = useCallback(() => {
    setIsPartnerTyping(false);
    void matchmakingService.cancelSearch();
  }, []);

  const sendMessage = useCallback(
    async (rawText: string): Promise<boolean> => {
      const validation = validateOutboundMessage(rawText);
      if (!validation.ok) {
        toast.error(validation.error);
        return false;
      }
      if (status !== 'connected' || partnerDisconnected) {
        toast.error('You are not currently connected to a stranger.');
        return false;
      }
      if (isSending) return false;

      const now = Date.now();
      const prev = lastSubmissionRef.current;
      if (prev && prev.text === validation.text && now - prev.time < 750) {
        return false;
      }

      const clientToken = generateId('tok');
      lastSubmissionRef.current = { text: validation.text, time: now };

      const optimisticId = generateId('msg_local');
      const optimisticMessage: ChatMessage = {
        id: optimisticId,
        sender: 'self',
        content: validation.text,
        timestamp: new Date().toISOString(),
        deliveryStatus: 'sending',
        clientToken,
      };

      setIsSending(true);
      setMessages((current) => [...current, optimisticMessage]);

      try {
        const sent = await matchmakingService.sendMessage(validation.text, clientToken);
        setMessages((current) =>
          current.map((msg) => (msg.id === optimisticId ? sent : msg))
        );
        return true;
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Message failed to send.';
        setMessages((current) =>
          current.map((item) =>
            item.id === optimisticId ? { ...item, deliveryStatus: 'failed' } : item
          )
        );
        toast.error(msg);
        return false;
      } finally {
        setIsSending(false);
      }
    },
    [isSending, partnerDisconnected, status]
  );

  const sendTyping = useCallback((isTyping: boolean) => {
    matchmakingService.sendTyping(isTyping);
  }, []);

  const leaveChat = useCallback(() => {
    setMessages([]);
    setSession(null);
    setPartnerDisconnected(false);
    setIsPartnerTyping(false);
    setErrorMessage(null);
    void matchmakingService.leaveChat();
  }, []);

  const nextStranger = useCallback(() => {
    setMessages([]);
    setSession(null);
    setPartnerDisconnected(false);
    setIsPartnerTyping(false);
    setErrorMessage(null);
    setTurnConfigured(null);
    void matchmakingService.nextStranger(getCallbacks());
  }, [getCallbacks]);

  const retryConnection = useCallback(() => {
    setErrorMessage(null);
    setPartnerDisconnected(false);
    void matchmakingService.retryConnection(getCallbacks());
  }, [getCallbacks]);

  const blockPeer = useCallback(async (): Promise<boolean> => {
    try {
      await matchmakingService.blockPeer();
      setMessages([]);
      setSession(null);
      setPartnerDisconnected(false);
      setIsPartnerTyping(false);
      setErrorMessage(null);
      toast.success('Stranger blocked. You will not be matched again for 7 days.');
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Could not block stranger.';
      toast.error(msg);
      return false;
    }
  }, []);

  const submitReport = useCallback(
    async (payload: {
      reason: ReportReason;
      details: string;
      includeEvidence: boolean;
      evidenceMessages: ReportEvidenceItem[];
      blockAlso?: boolean;
    }): Promise<boolean> => {
      try {
        await matchmakingService.submitReport({
          matchId: session?.sessionId ?? '',
          strangerId: session?.strangerId ?? 'Unknown Stranger',
          reason: payload.reason,
          details: payload.details.trim(),
          includeEvidence: payload.includeEvidence,
          evidenceMessages: payload.includeEvidence ? payload.evidenceMessages : [],
          submittedAt: new Date().toISOString(),
        });

        if (payload.blockAlso) {
          await matchmakingService.blockPeer().catch(() => undefined);
          setMessages([]);
          setSession(null);
          setPartnerDisconnected(false);
          setIsPartnerTyping(false);
          setErrorMessage(null);
          toast.success('Report submitted and stranger blocked.');
        } else {
          toast.success('Report submitted. Thank you for helping keep STRANGER respectful.');
        }
        return true;
      } catch (error) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Could not submit your report. Please try again.';
        toast.error(msg);
        return false;
      }
    },
    [session?.sessionId, session?.strangerId]
  );

  const value = useMemo<StrangerSessionContextValue>(
    () => ({
      status,
      session,
      messages,
      isPartnerTyping,
      isSending,
      partnerDisconnected,
      errorMessage,
      isConfigured: matchmakingService.isConfigured,
      turnConfigured,
      guidelinesAccepted,
      isGuidelinesOpen,
      openGuidelinesOrStart,
      acceptGuidelinesAndProceed,
      closeGuidelines,
      startSearch,
      cancelSearch,
      sendMessage,
      sendTyping,
      leaveChat,
      nextStranger,
      retryConnection,
      blockPeer,
      submitReport,
    }),
    [
      acceptGuidelinesAndProceed,
      blockPeer,
      cancelSearch,
      closeGuidelines,
      errorMessage,
      guidelinesAccepted,
      isGuidelinesOpen,
      isPartnerTyping,
      isSending,
      leaveChat,
      messages,
      nextStranger,
      openGuidelinesOrStart,
      partnerDisconnected,
      retryConnection,
      sendMessage,
      sendTyping,
      session,
      startSearch,
      status,
      submitReport,
      turnConfigured,
    ]
  );

  return (
    <StrangerSessionContext.Provider value={value}>
      {children}
    </StrangerSessionContext.Provider>
  );
}

export function useStrangerSession(): StrangerSessionContextValue {
  const ctx = useContext(StrangerSessionContext);
  if (!ctx) {
    throw new Error('useStrangerSession must be used within StrangerSessionProvider');
  }
  return ctx;
}
