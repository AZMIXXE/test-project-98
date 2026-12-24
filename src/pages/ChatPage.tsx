import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Search, SkipForward } from 'lucide-react';
import { APP_CONFIG } from '@/src/config/app';
import { useStrangerSession } from '@/src/hooks/useStrangerSession';
import { useAutoScroll } from '@/src/hooks/useAutoScroll';
import { useBeforeUnloadWarning } from '@/src/hooks/useBeforeUnloadWarning';
import { ChatHeader } from '@/src/components/chat/ChatHeader';
import { MessageBubble } from '@/src/components/chat/MessageBubble';
import { MessageComposer } from '@/src/components/chat/MessageComposer';
import { ReportDialog } from '@/src/components/dialogs/ReportDialog';
import { LeaveConfirmDialog } from '@/src/components/dialogs/LeaveConfirmDialog';
import { ErrorBanner } from '@/src/components/shared/ErrorBanner';
import { Logo } from '@/src/components/shared/Logo';
import { Button } from '@/src/components/ui/button';

export function ChatPage() {
  const navigate = useNavigate();
  const {
    status,
    session,
    messages,
    isPartnerTyping,
    isSending,
    partnerDisconnected,
    errorMessage,
    isConfigured,
    turnConfigured,
    openGuidelinesOrStart,
    startSearch,
    sendMessage,
    sendTyping,
    leaveChat,
    nextStranger,
    retryConnection,
    blockPeer,
    submitReport,
  } = useStrangerSession();

  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [nextConfirmOpen, setNextConfirmOpen] = useState(false);

  const hasActiveConversation = useMemo(
    () => messages.some((m) => m.sender === 'self' || m.sender === 'stranger'),
    [messages]
  );

  const isLiveConnected = status === 'connected' && !partnerDisconnected;
  const scrollEndRef = useAutoScroll<HTMLDivElement>([messages.length, isPartnerTyping]);

  useBeforeUnloadWarning(Boolean(session) && isLiveConnected && hasActiveConversation);

  const handleConfirmLeave = () => {
    leaveChat();
    navigate(APP_CONFIG.routes.home);
  };

  const handleLeaveClick = () => {
    if (isLiveConnected && hasActiveConversation) {
      setLeaveOpen(true);
    } else {
      handleConfirmLeave();
    }
  };

  const handleConfirmNext = () => {
    nextStranger();
    navigate(APP_CONFIG.routes.match);
  };

  const handleNextClick = () => {
    if (isLiveConnected && hasActiveConversation) {
      setNextConfirmOpen(true);
    } else {
      handleConfirmNext();
    }
  };

  const handleConfirmBlock = async () => {
    const blocked = await blockPeer();
    if (blocked) {
      navigate(APP_CONFIG.routes.home);
    }
  };

  const handleStartFromEmpty = () => {
    openGuidelinesOrStart(() => {
      startSearch();
      navigate(APP_CONFIG.routes.match);
    });
  };

  // Graceful recovery view if user refreshes /chat or lands here with no active session
  if (!session && status !== 'connected' && status !== 'reconnecting') {
    return (
      <div className="flex min-h-screen flex-col bg-white text-[#171923]">
        <header className="border-b border-[#E9EAF0] bg-white">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 sm:px-8">
            <Link to={APP_CONFIG.routes.home} aria-label="STRANGER home">
              <Logo />
            </Link>
            <Button asChild variant="ghost" size="sm">
              <Link to={APP_CONFIG.routes.home}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Home
              </Link>
            </Button>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-5 py-16 text-center">
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#171923]">
            No active conversation
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#777B89]">
            Because chats are never saved, refreshing or closing the page clears your previous session. Start a new match whenever you are ready.
          </p>
          {!isConfigured && (
            <ErrorBanner
              title="Supabase connection required"
              message="Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to connect live matches."
              className="mt-6 w-full text-left"
            />
          )}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Button size="lg" onClick={handleStartFromEmpty} disabled={!isConfigured}>
              <Search className="h-4 w-4" aria-hidden="true" />
              Find a Stranger
            </Button>
            <Button asChild variant="secondary" size="lg">
              <Link to={APP_CONFIG.routes.home}>Return Home</Link>
            </Button>
          </div>
        </main>
      </div>
    );
  }

  const strangerLabel = session?.strangerId ?? 'Stranger';

  return (
    <div className="flex h-dvh flex-col bg-white text-[#171923]">
      <ChatHeader
        strangerId={strangerLabel}
        status={status}
        partnerDisconnected={partnerDisconnected}
        onNextStranger={handleNextClick}
        onLeaveChat={handleLeaveClick}
        onOpenReport={() => setReportOpen(true)}
        onOpenBlock={() => setBlockOpen(true)}
      />

      {(status === 'failed' || status === 'reconnecting' || errorMessage) && !partnerDisconnected && (
        <div className="shrink-0 border-b border-[#E9EAF0] bg-[#F8F9FC] px-4 py-2.5 sm:px-6">
          <div className="mx-auto max-w-3xl">
            <ErrorBanner
              title={
                status === 'reconnecting'
                  ? 'Reconnecting to conversation'
                  : 'Connection interrupted'
              }
              message={
                errorMessage ??
                (status === 'reconnecting'
                  ? 'Hold on while we attempt to restore your peer-to-peer connection.'
                  : 'Messages cannot be delivered until the connection returns.')
              }
              onRetry={retryConnection}
              retryLabel={status === 'reconnecting' ? 'Retry now' : 'Reconnect'}
            />
          </div>
        </div>
      )}

      <main
        className="flex-1 overflow-y-auto px-4 py-6 sm:px-6"
        aria-label="Conversation messages"
      >
        <div className="mx-auto flex max-w-3xl flex-col gap-3">
          {turnConfigured === false && (
            <p className="mb-1 text-center text-[11px] text-[#777B89]">
              Direct peer-to-peer connection (STUN only). Restrictive networks may require TURN relay configuration.
            </p>
          )}

          {messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              strangerLabel={strangerLabel}
            />
          ))}

          <AnimatePresence>
            {isPartnerTyping && isLiveConnected && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.16 }}
                className="flex items-center gap-2 px-1 py-1 text-xs text-[#777B89]"
                aria-live="polite"
              >
                <span className="inline-flex items-center gap-1 rounded-full border border-[#E9EAF0] bg-[#F8F9FC] px-3 py-1.5">
                  <span>{strangerLabel} is typing</span>
                  <span className="ml-0.5 inline-flex gap-0.5" aria-hidden="true">
                    <span className="h-1 w-1 rounded-full bg-[#777B89] animate-pulse motion-reduce:animate-none" />
                    <span className="h-1 w-1 rounded-full bg-[#777B89] animate-pulse [animation-delay:160ms] motion-reduce:animate-none" />
                    <span className="h-1 w-1 rounded-full bg-[#777B89] animate-pulse [animation-delay:320ms] motion-reduce:animate-none" />
                  </span>
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {partnerDisconnected && (
            <div className="my-4 flex flex-col items-center gap-3 rounded-2xl border border-[#E9EAF0] bg-[#F8F9FC] p-6 text-center">
              <p className="text-sm font-medium text-[#171923]">
                {strangerLabel} has left the chat.
              </p>
              <p className="max-w-sm text-xs leading-relaxed text-[#777B89]">
                This conversation has ended and will not be saved. Ready to meet someone else?
              </p>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                <Button size="sm" onClick={handleConfirmNext}>
                  <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                  Next Stranger
                </Button>
                <Button variant="outline" size="sm" onClick={handleConfirmLeave}>
                  Back to Home
                </Button>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} aria-hidden="true" />
        </div>
      </main>

      <MessageComposer
        disabled={!isLiveConnected}
        isSending={isSending}
        disabledPlaceholder={
          partnerDisconnected
            ? 'Stranger left. Click Next Stranger to start a new chat.'
            : status === 'reconnecting'
              ? 'Reconnecting to resume chatting...'
              : 'Disconnected. Reconnect to send messages.'
        }
        onSend={sendMessage}
        onTypingChange={sendTyping}
      />

      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        strangerId={strangerLabel}
        recentMessages={messages}
        onSubmitReport={submitReport}
        onLeaveAfterReport={() => navigate(APP_CONFIG.routes.home)}
      />

      <LeaveConfirmDialog
        open={blockOpen}
        onOpenChange={setBlockOpen}
        title={`Block ${strangerLabel}?`}
        description="This immediately ends the conversation and prevents you from being paired with this stranger again for 7 days."
        confirmLabel="Block Stranger"
        onConfirm={() => void handleConfirmBlock()}
      />

      <LeaveConfirmDialog
        open={leaveOpen}
        onOpenChange={setLeaveOpen}
        onConfirm={handleConfirmLeave}
      />

      <LeaveConfirmDialog
        open={nextConfirmOpen}
        onOpenChange={setNextConfirmOpen}
        title="Skip to a new stranger?"
        description="Starting a new match will clear your current conversation immediately. You will not be able to message this stranger again."
        confirmLabel="Find Next Stranger"
        onConfirm={handleConfirmNext}
      />
    </div>
  );
}
