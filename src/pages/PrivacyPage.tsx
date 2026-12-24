import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { APP_CONFIG } from '@/src/config/app';
import { Navbar } from '@/src/components/shared/Navbar';
import { Footer } from '@/src/components/shared/Footer';

const PRIVACY_SECTIONS = [
  {
    id: 'information-processed',
    title: '1. What information is processed',
    paragraphs: [
      'STRANGER is designed around data minimization. We do not ask for your name, email address, phone number, profile picture, or password. You do not need an account to start a conversation.',
      'To deliver a temporary one-to-one session, your browser holds minimal in-memory state: a randomly generated session label (such as Stranger #8241), your current connection status, and the plain-text messages exchanged during that active session. We also store a single session-scoped flag indicating that you acknowledged the community guidelines.',
    ],
  },
  {
    id: 'how-matchmaking-works',
    title: '2. How matchmaking works',
    paragraphs: [
      'When you select Find a Stranger, STRANGER creates a silent temporary session using Supabase Anonymous Auth—no signup form, email, or password is shown, and tokens remain strictly in browser memory for the lifetime of the tab. Your session enters a temporary waiting queue coordinated by atomic PostgreSQL functions.',
      'Once another available participant is found (excluding yourself and any recently blocked peers), both browsers receive a match notification and temporary labels (such as Stranger #8241). Peer internal identifiers are never exposed directly to the other participant.',
    ],
  },
  {
    id: 'how-webrtc-works',
    title: '3. How WebRTC works',
    paragraphs: [
      'Actual chat messages travel over encrypted WebRTC RTCDataChannel connections directly between browsers. Supabase Realtime is used strictly to exchange authorized SDP offers, answers, and ICE signaling candidates—not normal chat messages.',
      'If a strict firewall or symmetric NAT prevents a direct connection between two browsers, traffic can route through an optional configured TURN relay server via the authenticated ice-servers Edge Function.',
    ],
  },
  {
    id: 'message-storage',
    title: '4. Whether messages are stored',
    paragraphs: [
      'Conversations are ephemeral. There is no chat messages table in our database, and STRANGER does not log message contents in application logs. When you click Leave Chat, switch to Next Stranger, block a peer, or close your browser tab, the local transcript is cleared immediately.',
      'If you submit a safety report, no chat messages are included unless you explicitly check the consent box and select up to 5 recent messages to share as evidence. Reports automatically expire after 30 days.',
    ],
  },
  {
    id: 'network-exposure',
    title: '5. Network information that may be exposed',
    paragraphs: [
      'Because peer-to-peer WebRTC negotiates network paths directly between browsers, an un-relayed connection can technically expose your IP address to the other peer through standard ICE network candidates. IP addresses can sometimes suggest an approximate city or internet service provider.',
      'Before production launch, users seeking additional network privacy should understand whether relay-only mode (TURN) or a reputable VPN is enabled. Standard server-based web traffic also involves temporary processing of IP addresses and basic browser metadata to prevent abuse, rate-limit spam, and keep the service reachable.',
    ],
  },
  {
    id: 'retention-deletion',
    title: '6. Data retention and deletion',
    paragraphs: [
      'Because STRANGER does not maintain user accounts or permanent chat logs, there is no profile database to delete after normal use. Closing the page ends your session and removes the temporary conversation transcript from your browser.',
      'Any ephemeral session-storage flag acknowledging our community guidelines is automatically cleared when your browser tab or session closes. Moderation reports submitted in a future production backend will be retained only as long as necessary for safety review, abuse prevention, and legal compliance.',
    ],
  },
  {
    id: 'third-party-infrastructure',
    title: '7. Third-party infrastructure',
    paragraphs: [
      'Operating a reliable global web app relies on carefully limited infrastructure providers for static hosting, content delivery, WebRTC STUN/TURN connectivity, and abuse protection. When third-party relays are used, they process only the routing metadata required to deliver encrypted packets in transit.',
      'STRANGER does not sell personal information, run invasive behavioral ad profiles across chats, or share private message contents with advertisers.',
    ],
  },
] as const;

export function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#171923]">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-12 sm:px-8 sm:py-16">
        <Link
          to={APP_CONFIG.routes.home}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#777B89] transition-colors hover:text-[#171923]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to home
        </Link>

        <div className="mt-6 max-w-2xl border-b border-[#E9EAF0] pb-8">
          <h1 className="text-3xl font-bold tracking-[-0.025em] text-[#171923] sm:text-4xl">
            Privacy Policy
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[#777B89]">
            Plain-language explanation of how STRANGER handles ephemeral text conversations, matchmaking, WebRTC peer connections, and network metadata.
          </p>
          <p className="mt-4 text-xs text-[#777B89] tabular-nums">
            Last updated: December 2026 · Frontend architecture overview
          </p>
        </div>

        <div className="mt-10 grid gap-12 lg:grid-cols-12">
          <aside className="hidden lg:col-span-4 lg:block">
            <nav
              aria-label="Privacy policy sections"
              className="sticky top-24 space-y-1 border-r border-[#E9EAF0] pr-6"
            >
              <p className="mb-3 text-xs font-semibold text-[#171923]">On this page</p>
              {PRIVACY_SECTIONS.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="block rounded-lg py-1.5 text-sm text-[#777B89] transition-colors hover:text-[#171923]"
                >
                  {section.title}
                </a>
              ))}
            </nav>
          </aside>

          <article className="space-y-10 lg:col-span-8">
            {PRIVACY_SECTIONS.map((section) => (
              <section
                key={section.id}
                id={section.id}
                className="scroll-mt-24 space-y-3"
              >
                <h2 className="text-xl font-semibold tracking-tight text-[#171923]">
                  {section.title}
                </h2>
                {section.paragraphs.map((text, idx) => (
                  <p
                    key={idx}
                    className="max-w-[68ch] text-[15px] leading-[1.7] text-[#4A4E5A]"
                  >
                    {text}
                  </p>
                ))}
              </section>
            ))}

            <div className="rounded-2xl border border-[#E9EAF0] bg-[#F8F9FC] p-6">
              <p className="text-sm font-semibold text-[#171923]">
                Related policy
              </p>
              <p className="mt-1 text-sm leading-relaxed text-[#777B89]">
                Review our expectations for respectful behavior, reporting, and spam prevention in our{' '}
                <Link
                  to={APP_CONFIG.routes.terms}
                  className="font-medium text-[#635BDB] underline underline-offset-2 hover:text-[#5148C7]"
                >
                  Terms & Community Guidelines
                </Link>
                .
              </p>
            </div>
          </article>
        </div>
      </main>

      <Footer />
    </div>
  );
}
