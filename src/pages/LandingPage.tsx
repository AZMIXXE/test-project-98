import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  EyeOff,
  Flag,
  LogOut,
  MessageSquareText,
  ShieldCheck,
  UserRoundX,
} from 'lucide-react';
import { APP_CONFIG } from '@/src/config/app';
import { useStrangerSession } from '@/src/hooks/useStrangerSession';
import { Navbar } from '@/src/components/shared/Navbar';
import { Footer } from '@/src/components/shared/Footer';
import { EditorialImage } from '@/src/components/shared/EditorialImage';
import { FeatureCard } from '@/src/components/landing/FeatureCard';
import { PrivacyCard } from '@/src/components/landing/PrivacyCard';
import { Button } from '@/src/components/ui/button';

export function LandingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { openGuidelinesOrStart, startSearch } = useStrangerSession();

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

  const handleStartMatching = () => {
    openGuidelinesOrStart(() => {
      startSearch();
      navigate(APP_CONFIG.routes.match);
    });
  };

  const scrollToHowItWorks = () => {
    const el = document.getElementById('how-it-works');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#171923]">
      <Navbar />

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-5 pb-20 pt-12 sm:px-8 sm:pb-24 sm:pt-16 lg:pt-20">
          <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col justify-center lg:col-span-6"
            >
              <h1 className="text-[clamp(2.4rem,4.5vw,3.75rem)] font-bold leading-[1.06] tracking-[-0.03em] text-[#171923]">
                A conversation can start anywhere.
              </h1>

              <p className="mt-6 max-w-xl text-base leading-[1.68] text-[#777B89] sm:text-[17px]">
                Meet someone new in a quiet, text-only one-to-one room. No profiles to curate, no accounts to manage, and no saved message archive following you around.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button size="lg" onClick={handleStartMatching}>
                  Find a Stranger
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button size="lg" variant="secondary" onClick={scrollToHowItWorks}>
                  How It Works
                </Button>
              </div>

              <dl className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#E9EAF0] pt-6 text-xs font-medium text-[#777B89]">
                <div className="inline-flex items-center">
                  <dt className="sr-only">Registration</dt>
                  <dd>No signup required</dd>
                </div>
                <span aria-hidden="true" className="text-[#C9CCD8]">·</span>
                <div className="inline-flex items-center">
                  <dt className="sr-only">Identity</dt>
                  <dd>No permanent profile</dd>
                </div>
                <span aria-hidden="true" className="text-[#C9CCD8]">·</span>
                <div className="inline-flex items-center">
                  <dt className="sr-only">History</dt>
                  <dd>No saved chat history</dd>
                </div>
              </dl>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6"
            >
              <EditorialImage
                src={APP_CONFIG.assets.heroConversation}
                alt="Two minimalist off-white chairs facing each other in a serene sunlit room"
                fallbackLabel="Private one-to-one text conversations"
                className="aspect-[4/3] w-full lg:h-full"
              />
            </motion.div>
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="scroll-mt-20 border-t border-[#E9EAF0] bg-[#F8F9FC]"
        >
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
            <div className="max-w-xl">
              <p className="text-sm font-medium text-[#635BDB]">How it works</p>
              <h2 className="mt-2 text-2xl font-bold tracking-[-0.02em] text-[#171923] sm:text-3xl">
                Three calm steps from landing to talking.
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[#777B89]">
                We removed feeds, bios, friend lists, and media noise so every match stays focused on a single text conversation.
              </p>
            </div>

            <div className="mt-12 grid gap-4 md:grid-cols-12">
              <FeatureCard
                stepNumber="01"
                title="Start a match"
                description="Tap Find a Stranger and acknowledge the brief community guidelines. No email address, username, or password is ever requested."
                icon={<MessageSquareText className="h-4 w-4" aria-hidden="true" />}
                className="md:col-span-5"
              />
              <FeatureCard
                stepNumber="02"
                title="Meet one stranger at a time"
                description="You are paired with a temporary label like Stranger #8241 inside a distraction-free text room. Enter sends your note immediately."
                icon={<EyeOff className="h-4 w-4" aria-hidden="true" />}
                className="md:col-span-4"
              />
              <FeatureCard
                stepNumber="03"
                title="Move on cleanly"
                description="Skip to a new person or leave whenever you want. The current transcript clears immediately from your screen."
                icon={<LogOut className="h-4 w-4" aria-hidden="true" />}
                className="md:col-span-3"
              />
            </div>
          </div>
        </section>

        {/* Privacy */}
        <section
          id="privacy"
          className="scroll-mt-20 mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-24"
        >
          <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-between lg:col-span-5">
              <div>
                <p className="text-sm font-medium text-[#635BDB]">Privacy</p>
                <h2 className="mt-2 text-2xl font-bold tracking-[-0.02em] text-[#171923] sm:text-3xl">
                  Built to remember as little as possible.
                </h2>
                <p className="mt-3 text-[15px] leading-relaxed text-[#777B89]">
                  Privacy starts with what we choose not to collect. Every design decision keeps conversations ephemeral and accounts out of the equation.
                </p>
              </div>

              <EditorialImage
                src={APP_CONFIG.assets.privacyLayers}
                alt="Minimal translucent frosted glass layers resting on cool gray stone"
                fallbackLabel="Minimal data footprint by design"
                className="mt-8 aspect-[4/3] w-full"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
              <PrivacyCard
                icon={<UserRoundX className="h-5 w-5" aria-hidden="true" />}
                title="No accounts or profiles"
                description="You never register an identity, pick a handle, or link a phone number. Every conversation begins fresh."
                className="sm:col-span-2"
              />
              <PrivacyCard
                icon={<EyeOff className="h-5 w-5" aria-hidden="true" />}
                title="Ephemeral transcripts"
                description="Messages live only in active session memory while you are connected and clear when you leave or switch matches."
              />
              <PrivacyCard
                icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
                title="Honest network disclosures"
                description="Peer-to-peer WebRTC connections can reveal IP details unless relayed. Read exactly how matching works before you chat."
              />

              <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E9EAF0] bg-white p-6 sm:col-span-2 sm:flex-row sm:items-center">
                <div>
                  <h3 className="text-sm font-semibold text-[#171923]">
                    Want the full technical explanation?
                  </h3>
                  <p className="mt-1 text-sm text-[#777B89]">
                    Review data handling, WebRTC peer mechanics, and retention details in plain English.
                  </p>
                </div>
                <Button asChild variant="outline" size="default">
                  <Link to={APP_CONFIG.routes.privacy}>Read Privacy Policy</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* Safety */}
        <section
          id="safety"
          className="scroll-mt-20 border-t border-[#E9EAF0] bg-[#F8F9FC]"
        >
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-5">
                <p className="text-sm font-medium text-[#635BDB]">Safety</p>
                <h2 className="mt-2 text-2xl font-bold tracking-[-0.02em] text-[#171923] sm:text-3xl">
                  Simple controls that keep you in charge.
                </h2>
                <p className="mt-3 text-[15px] leading-relaxed text-[#777B89]">
                  Anonymity should never feel trapped. Every chat header keeps leave, skip, and report actions one click away on both desktop and mobile.
                </p>
              </div>

              <div className="divide-y divide-[#E9EAF0] rounded-2xl border border-[#E9EAF0] bg-white lg:col-span-7">
                <div className="flex items-start gap-4 p-6">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F8F9FC] text-[#171923] border border-[#E9EAF0]">
                    <MessageSquareText className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#171923]">
                      Text-only MVP
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#777B89]">
                      No unsolicited camera feeds, microphones, or media attachments. Only plain text travels through the conversation view.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4 p-6">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F8F9FC] text-[#DC4C4C] border border-[#E9EAF0]">
                    <Flag className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#171923]">
                      Private reporting & instant exit
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#777B89]">
                      Flag harassment, spam, privacy risks, or unsafe messages without alerting the other person, with the option to leave immediately.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
                  <p className="text-sm text-[#777B89]">
                    Read our rules on harassment, spam, and acceptable use.
                  </p>
                  <Button asChild variant="outline" size="sm">
                    <Link to={APP_CONFIG.routes.terms}>Community Guidelines</Link>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="mx-auto max-w-6xl px-5 py-20 text-center sm:px-8 sm:py-28">
          <div className="mx-auto max-w-xl">
            <h2 className="text-3xl font-bold tracking-[-0.025em] text-[#171923] sm:text-4xl">
              Ready when you are.
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-[#777B89]">
              No sign-in screen. No profile setup. Just a quiet space to meet one random stranger and see where the conversation goes.
            </p>
            <div className="mt-8">
              <Button size="lg" onClick={handleStartMatching}>
                Find a Stranger
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
