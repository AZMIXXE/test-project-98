import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, RotateCcw, Search, X } from 'lucide-react';
import { APP_CONFIG, STATUS_META } from '@/src/config/app';
import { useStrangerSession } from '@/src/hooks/useStrangerSession';
import { Logo } from '@/src/components/shared/Logo';
import { ConnectionStatus } from '@/src/components/shared/ConnectionStatus';
import { ErrorBanner } from '@/src/components/shared/ErrorBanner';
import { MatchingRadar } from '@/src/components/matching/MatchingRadar';
import { Button } from '@/src/components/ui/button';
import type { MatchStatus } from '@/src/types/chat';

function getHeadline(status: MatchStatus): string {
  switch (status) {
    case 'searching':
      return 'Finding someone for you...';
    case 'match_found':
      return 'We found a stranger.';
    case 'connecting':
      return 'Connecting peer-to-peer...';
    case 'connected':
      return 'You are connected.';
    case 'cancelled':
      return 'Search cancelled.';
    case 'failed':
      return 'Could not connect right now.';
    case 'reconnecting':
      return 'Reconnecting...';
    case 'idle':
    default:
      return 'Ready for a new conversation?';
  }
}

export function MatchPage() {
  const navigate = useNavigate();
  const {
    status,
    session,
    errorMessage,
    isConfigured,
    openGuidelinesOrStart,
    startSearch,
    cancelSearch,
    retryConnection,
  } = useStrangerSession();

  // Transition smoothly into /chat once WebRTC DataChannel is open
  useEffect(() => {
    if (status === 'connected') {
      const timer = setTimeout(() => {
        navigate(APP_CONFIG.routes.chat);
      }, 280);
      return () => clearTimeout(timer);
    }
  }, [navigate, status]);

  const handleStart = () => {
    openGuidelinesOrStart(() => {
      startSearch();
    });
  };

  const isBusy =
    status === 'searching' || status === 'match_found' || status === 'connecting';

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#171923]">
      <header className="border-b border-[#E9EAF0] bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link
            to={APP_CONFIG.routes.home}
            aria-label="STRANGER home"
            onClick={() => {
              if (isBusy) cancelSearch();
            }}
          >
            <Logo />
          </Link>

          <Button asChild variant="ghost" size="sm">
            <Link
              to={APP_CONFIG.routes.home}
              onClick={() => {
                if (isBusy) cancelSearch();
              }}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Home
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 py-12 sm:px-8">
        <div className="w-full rounded-3xl border border-[#E9EAF0] bg-white p-8 text-center shadow-[0_1px_2px_rgba(23,25,35,0.03)] sm:p-12">
          <MatchingRadar status={status} />

          <div className="mt-6 flex justify-center">
            <ConnectionStatus status={status} />
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={status}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="mt-4"
            >
              <h1 className="text-2xl font-bold tracking-[-0.025em] text-[#171923] sm:text-3xl">
                {getHeadline(status)}
              </h1>

              <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#777B89] sm:text-[15px]">
                {session && (status === 'match_found' || status === 'connecting' || status === 'connected') ? (
                  <>
                    Paired with{' '}
                    <span className="font-medium text-[#171923] tabular-nums">
                      {session.strangerId}
                    </span>
                    . {STATUS_META[status].description}
                  </>
                ) : (
                  STATUS_META[status].description
                )}
              </p>
            </motion.div>
          </AnimatePresence>

          {!isConfigured && (
            <ErrorBanner
              title="Supabase connection required"
              message="Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment variables (Vercel or .env.local), then run the SQL migration in supabase/migrations/ to enable live matchmaking."
              className="mt-6 text-left"
            />
          )}

          {isConfigured && status === 'failed' && errorMessage && (
            <ErrorBanner
              message={errorMessage}
              onRetry={retryConnection}
              className="mt-6 text-left"
            />
          )}

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {isBusy && (
              <Button variant="outline" size="lg" onClick={cancelSearch}>
                <X className="h-4 w-4" aria-hidden="true" />
                Cancel Search
              </Button>
            )}

            {(status === 'idle' || status === 'cancelled') && (
              <Button size="lg" onClick={handleStart} disabled={!isConfigured}>
                <Search className="h-4 w-4" aria-hidden="true" />
                Find a Stranger
              </Button>
            )}

            {status === 'failed' && isConfigured && (
              <Button size="lg" onClick={handleStart}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Start New Search
              </Button>
            )}

            {status === 'reconnecting' && (
              <>
                <Button variant="outline" size="lg" onClick={cancelSearch}>
                  Cancel
                </Button>
                <Button size="lg" onClick={retryConnection}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Retry Now
                </Button>
              </>
            )}

            {status === 'connected' && (
              <Button size="lg" onClick={() => navigate(APP_CONFIG.routes.chat)}>
                Enter Chat
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
          </div>

          <p className="mt-8 text-xs text-[#777B89]">
            Direct WebRTC text · Anonymous session · No chat history saved
          </p>
        </div>
      </main>
    </div>
  );
}
