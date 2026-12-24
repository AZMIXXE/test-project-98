import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { APP_CONFIG } from '@/src/config/app';
import { Navbar } from '@/src/components/shared/Navbar';
import { Footer } from '@/src/components/shared/Footer';

const TERMS_SECTIONS = [
  {
    id: 'acceptable-use',
    title: '1. Acceptable use',
    paragraphs: [
      'STRANGER is intended for spontaneous, respectful, text-only conversations between consenting adults. You may use the service only for lawful purposes and in a way that respects the safety and comfort of the person paired with you.',
      'By starting a match, you agree not to impersonate others in a deceptive way, attempt to compromise the platform, disrupt matchmaking queues, or automate conversations with bots or scraping tools.',
    ],
  },
  {
    id: 'guidelines',
    title: '2. Community guidelines',
    paragraphs: [
      'Good anonymous conversations rely on basic empathy. Listen thoughtfully, assume you are talking to a real person having a real day, and exit politely if a topic is not a fit.',
      'Never share sensitive personal details such as your home address, legal name, school or workplace schedule, government ID numbers, passwords, or payment details. Never pressure a stranger to reveal theirs.',
    ],
  },
  {
    id: 'harassment',
    title: '3. Harassment prevention',
    paragraphs: [
      'We have zero tolerance for threats, bullying, hate speech, targeted slurs, coercion, stalking behavior, or unwanted sexual content. Content that promotes violence, self-harm, or exploitation is strictly prohibited.',
      'Disagreements happen in open conversation, but attacks on a person are never acceptable. If someone crosses a line, use the Leave Chat or Report control immediately.',
    ],
  },
  {
    id: 'spam-prevention',
    title: '4. Spam and solicitation prevention',
    paragraphs: [
      'Do not use STRANGER to flood conversations with repeated messages, phishing links, affiliate promotions, cryptocurrency pitches, advertising, or unsolicited social media funnels.',
      'Production rate limits and abuse heuristics may temporarily restrict sessions that display automated or repetitive spamming behavior.',
    ],
  },
  {
    id: 'reporting-blocking',
    title: '5. Reporting and blocking policies',
    paragraphs: [
      'Every active conversation provides dedicated Block and Report buttons inside the chat header. Blocking immediately disconnects both participants and prevents re-matching with that peer for 7 days. Reports are confidential and never notify the reported participant.',
      'Conversations are never attached silently when you file a report. You may optionally opt in with explicit consent to attach up to 5 selected recent messages as evidence. Leaving a conversation immediately disconnects you and clears the local chat transcript.',
    ],
  },
  {
    id: 'temporary-service',
    title: '6. Service availability & disclaimers',
    paragraphs: [
      'STRANGER is provided as-is without guarantees of uninterrupted uptime or permanent message storage. Because chats are intentionally ephemeral and anonymous, we cannot recover conversations after you leave, skip, or close your browser tab.',
      'We may update these terms and community guidelines as the platform evolves from its current frontend preview phase into a live peer-to-peer service.',
    ],
  },
] as const;

export function TermsPage() {
  const location = useLocation();

  useEffect(() => {
    if (location.hash) {
      const targetId = location.hash.replace('#', '');
      const el = document.getElementById(targetId);
      if (el) {
        requestAnimationFrame(() => {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
    }
  }, [location.hash]);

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
            Terms & Community Guidelines
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[#777B89]">
            Clear rules covering acceptable use, harassment and spam prevention, and how reporting and disconnection protect every conversation.
          </p>
          <p className="mt-4 text-xs text-[#777B89] tabular-nums">
            Last updated: December 2026 · Text-only anonymous platform
          </p>
        </div>

        <div className="mt-10 grid gap-12 lg:grid-cols-12">
          <aside className="hidden lg:col-span-4 lg:block">
            <nav
              aria-label="Terms sections"
              className="sticky top-24 space-y-1 border-r border-[#E9EAF0] pr-6"
            >
              <p className="mb-3 text-xs font-semibold text-[#171923]">On this page</p>
              {TERMS_SECTIONS.map((section) => (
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
            {TERMS_SECTIONS.map((section) => (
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
                Privacy & WebRTC disclosure
              </p>
              <p className="mt-1 text-sm leading-relaxed text-[#777B89]">
                Learn what minimal data is processed during matchmaking and chatting in our{' '}
                <Link
                  to={APP_CONFIG.routes.privacy}
                  className="font-medium text-[#635BDB] underline underline-offset-2 hover:text-[#5148C7]"
                >
                  Privacy Policy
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
