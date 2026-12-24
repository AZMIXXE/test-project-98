import { Link } from 'react-router-dom';
import { APP_CONFIG } from '@/src/config/app';
import { Logo } from '@/src/components/shared/Logo';

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-[#E9EAF0] bg-[#F8F9FC]">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-start">
          <div className="max-w-xs">
            <Link
              to={APP_CONFIG.routes.home}
              className="inline-flex items-center rounded-lg"
              aria-label="STRANGER home"
            >
              <Logo />
            </Link>
            <p className="mt-3 text-sm leading-relaxed text-[#777B89]">
              Private, text-only one-to-one conversations without accounts, public profiles, or saved chat history.
            </p>
          </div>

          <div className="flex flex-wrap gap-x-12 gap-y-6 text-sm">
            <div className="flex flex-col gap-2.5">
              <span className="font-semibold text-[#171923]">Platform</span>
              <Link
                to={`${APP_CONFIG.routes.home}#how-it-works`}
                className="text-[#777B89] transition-colors hover:text-[#171923]"
              >
                How It Works
              </Link>
              <Link
                to={`${APP_CONFIG.routes.home}#privacy`}
                className="text-[#777B89] transition-colors hover:text-[#171923]"
              >
                Privacy
              </Link>
              <Link
                to={`${APP_CONFIG.routes.home}#safety`}
                className="text-[#777B89] transition-colors hover:text-[#171923]"
              >
                Safety
              </Link>
            </div>

            <div className="flex flex-col gap-2.5">
              <span className="font-semibold text-[#171923]">Policies</span>
              <Link
                to={APP_CONFIG.routes.privacy}
                className="text-[#777B89] transition-colors hover:text-[#171923]"
              >
                Privacy Policy
              </Link>
              <Link
                to={APP_CONFIG.routes.terms}
                className="text-[#777B89] transition-colors hover:text-[#171923]"
              >
                Terms of Use
              </Link>
              <Link
                to={`${APP_CONFIG.routes.terms}#guidelines`}
                className="text-[#777B89] transition-colors hover:text-[#171923]"
              >
                Community Guidelines
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col justify-between gap-2 border-t border-[#E9EAF0] pt-6 text-xs text-[#777B89] sm:flex-row sm:items-center">
          <p className="tabular-nums">© {year} STRANGER. Text-only anonymous conversations.</p>
          <p>No accounts · No public profiles · No permanent logs</p>
        </div>
      </div>
    </footer>
  );
}
