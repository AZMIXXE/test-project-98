import { useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { APP_CONFIG } from '@/src/config/app';
import { StrangerSessionProvider } from '@/src/hooks/useStrangerSession';
import { TooltipProvider } from '@/src/components/ui/tooltip';
import { GuidelinesPromptDialog } from '@/src/components/dialogs/GuidelinesPromptDialog';
import { LandingPage } from '@/src/pages/LandingPage';
import { MatchPage } from '@/src/pages/MatchPage';
import { ChatPage } from '@/src/pages/ChatPage';
import { PrivacyPage } from '@/src/pages/PrivacyPage';
import { TermsPage } from '@/src/pages/TermsPage';

function ScrollToTopOnRouteChange() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [pathname, hash]);

  return null;
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={250}>
        <StrangerSessionProvider>
          <BrowserRouter>
            <ScrollToTopOnRouteChange />
            <Routes>
              <Route path={APP_CONFIG.routes.home} element={<LandingPage />} />
              <Route path={APP_CONFIG.routes.match} element={<MatchPage />} />
              <Route path={APP_CONFIG.routes.chat} element={<ChatPage />} />
              <Route path={APP_CONFIG.routes.privacy} element={<PrivacyPage />} />
              <Route path={APP_CONFIG.routes.terms} element={<TermsPage />} />
              <Route
                path="*"
                element={<Navigate to={APP_CONFIG.routes.home} replace />}
              />
            </Routes>
            <GuidelinesPromptDialog />
            <Toaster
              position="bottom-center"
              toastOptions={{
                style: {
                  background: '#FFFFFF',
                  border: '1px solid #E9EAF0',
                  color: '#171923',
                  fontFamily: 'Plus Jakarta Sans, sans-serif',
                  fontSize: '13px',
                },
              }}
            />
          </BrowserRouter>
        </StrangerSessionProvider>
      </TooltipProvider>
    </MotionConfig>
  );
}
