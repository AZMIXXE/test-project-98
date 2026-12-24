import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, X } from 'lucide-react';
import { APP_CONFIG } from '@/src/config/app';
import { useStrangerSession } from '@/src/hooks/useStrangerSession';
import { Logo } from '@/src/components/shared/Logo';
import { Button } from '@/src/components/ui/button';

const NAV_LINKS = [
  { label: 'How It Works', hash: 'how-it-works' },
  { label: 'Privacy', hash: 'privacy' },
  { label: 'Safety', hash: 'safety' },
] as const;

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { openGuidelinesOrStart, startSearch } = useStrangerSession();

  const handleFindStranger = () => {
    setMobileOpen(false);
    openGuidelinesOrStart(() => {
      startSearch();
      navigate(APP_CONFIG.routes.match);
    });
  };

  const handleSectionLink = (hash: string) => {
    setMobileOpen(false);
    if (location.pathname === APP_CONFIG.routes.home) {
      const target = document.getElementById(hash);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    navigate(`${APP_CONFIG.routes.home}#${hash}`);
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#E9EAF0] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-5 sm:px-8">
        <Link
          to={APP_CONFIG.routes.home}
          className="inline-flex items-center whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#635BDB]"
          aria-label="STRANGER home"
        >
          <Logo />
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-8 md:flex"
        >
          {NAV_LINKS.map((item) => (
            <button
              key={item.hash}
              type="button"
              onClick={() => handleSectionLink(item.hash)}
              className="relative py-1 text-sm font-medium text-[#777B89] whitespace-nowrap shrink-0 transition-colors hover:text-[#171923] after:absolute after:bottom-0 after:left-0 after:h-[1.5px] after:w-0 after:bg-[#635BDB] after:transition-all after:duration-200 hover:after:w-full cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <Button
            onClick={handleFindStranger}
            size="default"
            className="hidden md:inline-flex"
          >
            Find a Stranger
          </Button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation-panel"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E9EAF0] bg-white text-[#171923] transition-colors hover:bg-[#F8F9FC] md:hidden cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            id="mobile-navigation-panel"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="border-t border-[#E9EAF0] bg-white px-5 pb-5 pt-3 md:hidden"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => (
                <button
                  key={item.hash}
                  type="button"
                  onClick={() => handleSectionLink(item.hash)}
                  className="flex h-11 w-full items-center rounded-xl px-3 text-left text-[15px] font-medium text-[#171923] transition-colors hover:bg-[#F8F9FC] cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
              <Link
                to={APP_CONFIG.routes.privacy}
                onClick={() => setMobileOpen(false)}
                className="flex h-11 w-full items-center rounded-xl px-3 text-[15px] font-medium text-[#777B89] transition-colors hover:bg-[#F8F9FC] hover:text-[#171923]"
              >
                Privacy Policy
              </Link>
              <Link
                to={APP_CONFIG.routes.terms}
                onClick={() => setMobileOpen(false)}
                className="flex h-11 w-full items-center rounded-xl px-3 text-[15px] font-medium text-[#777B89] transition-colors hover:bg-[#F8F9FC] hover:text-[#171923]"
              >
                Terms & Guidelines
              </Link>
              <Button
                onClick={handleFindStranger}
                size="lg"
                className="mt-3 w-full"
              >
                Find a Stranger
              </Button>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
