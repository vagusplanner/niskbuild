'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { getSafeSession } from '@/lib/supabaseSession';
import AppTopNav from '@/app/components/AppTopNav';
import NiskBuildLogo from '@/app/components/NiskBuildLogo';
import LandingV2HeroDemo from '@/app/components/LandingV2HeroDemo';
import ContactForm from '@/app/components/ContactForm';
import { FOOTER_LINKS } from '@/lib/landing-nav';
import FollowUsLinks from '@/app/components/FollowUsLinks';
import { PRICING_FAQ, PRICING_TIERS } from '@/lib/pricing-tiers';

const COMPARISON_ROWS = [
  {
    other: 'Your app lives on their servers',
    ours: 'Your app is yours — export it anytime',
  },
  {
    other: 'Cancel, and your work is gone',
    ours: 'Cancel, and you still have the code',
  },
  {
    other: '“Export” often means a locked preview',
    ours: 'Export means the real source, ready to deploy',
  },
] as const;

const HOW_STEPS = [
  {
    n: '1',
    title: 'Describe it',
    body: 'Tell NiskBuild what you want to build, in plain English. “A booking site for my dental clinic” is enough to start.',
  },
  {
    n: '2',
    title: 'Watch it get built',
    body: 'Real AI writes real code in front of you — HTML, CSS, and JavaScript streaming into a live preview as it’s generated.',
  },
  {
    n: '3',
    title: 'Make it yours',
    body: 'Add pages, tweak, iterate. Your recent versions are saved so you can always roll back.',
  },
  {
    n: '4',
    title: 'Take it with you',
    body: 'Export the full source code, deploy a live preview, or hand it to a developer to take further. It’s yours either way.',
  },
] as const;

const PROOF_CARDS = [
  {
    prompt: 'medical/dental clinic',
    label: 'Clinical',
    src: '/images/proof/medical-clinic.png',
    accent: '#2d6a5a',
  },
  {
    prompt: 'a vintage/retro shop',
    label: 'Retail',
    src: '/images/proof/vintage-shop.png',
    accent: '#964B00',
  },
  {
    prompt: 'SaaS analytics dashboard',
    label: 'Product',
    src: '/images/proof/saas-dashboard.png',
    accent: '#2F80ED',
  },
] as const;

const TEASER_TIER_KEYS = ['Sandbox', 'Basic', 'Pro Worker'] as const;

/** Decorative stock imagery — copper/iron overlay so photos blend with the brand. */
function AtmosphereImage({
  src,
  alt,
  sizes,
  priority,
  className,
  imageClassName,
}: {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
  imageClassName?: string;
}) {
  return (
    <div className={`overflow-hidden ${className ?? 'relative'}`}>
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        className={`object-cover ${imageClassName ?? ''}`}
      />
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(165deg, rgba(30, 26, 22, 0.42) 0%, rgba(36, 32, 24, 0.55) 45%, rgba(30, 26, 22, 0.78) 100%), linear-gradient(135deg, rgba(184, 115, 51, 0.38) 0%, transparent 58%)',
        }}
      />
    </div>
  );
}

function StartCta({
  isLoggedIn,
  className = '',
  label = 'Start free — no card required',
}: {
  isLoggedIn: boolean;
  className?: string;
  label?: string;
}) {
  if (isLoggedIn) {
    return (
      <Link href="/builder" className={`btn-primary px-8 py-3 rounded-xl font-semibold ${className}`}>
        Open Builder →
      </Link>
    );
  }
  return (
    <Link href="/signup" className={`btn-primary px-8 py-3 rounded-xl font-semibold ${className}`}>
      {label}
    </Link>
  );
}

export default function LandingV2Page() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    getSafeSession().then((session) => setIsLoggedIn(!!session?.user));
  }, []);

  const teaserTiers = TEASER_TIER_KEYS.map((name) =>
    PRICING_TIERS.find((t) => t.name === name)
  ).filter((t): t is (typeof PRICING_TIERS)[number] => !!t);

  return (
    <div className="theme-parchment min-h-screen bg-nisk text-[var(--foreground)]">
      <AppTopNav variant="marketing" />

      {/* 1. HERO */}
      <section className="relative pt-16 md:pt-20 pb-20 px-4 overflow-hidden">
        <AtmosphereImage
          src="/images/landing/hero-circuit-glow.jpg"
          alt=""
          priority
          sizes="(max-width: 768px) 100vw, 42vw"
          className="pointer-events-none absolute inset-x-0 top-0 h-[16rem] sm:h-[20rem] md:inset-y-0 md:left-auto md:right-0 md:h-auto md:w-[42%]"
          imageClassName="object-[center_18%] md:object-center"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[16rem] sm:h-[20rem] md:inset-y-0 md:left-auto md:right-0 md:h-auto md:w-[42%]"
          style={{
            background:
              'linear-gradient(to bottom, transparent 35%, var(--bg-base) 96%), linear-gradient(to right, var(--bg-base) 0%, transparent 38%)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            background:
              'radial-gradient(ellipse 70% 50% at 70% 0%, var(--copper-glow), transparent 55%)',
          }}
        />
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="grid lg:grid-cols-[1.05fr_1fr] gap-10 lg:gap-14 items-center">
            <div>
              <p className="text-xs md:text-sm font-semibold uppercase tracking-[0.16em] text-[var(--copper-melt)] mb-4">
                Own your code. Not a subscription to your own idea.
              </p>
              <h1 className="text-4xl md:text-5xl lg:text-[3.25rem] font-bold tracking-tight leading-[1.12] mb-5 text-[var(--nisk-color)]">
                Describe your app.{' '}
                <span className="text-gradient-brand">Get real code.</span>{' '}
                Keep it forever.
              </h1>
              <p className="text-base md:text-lg text-nisk-muted leading-relaxed mb-8 max-w-xl">
                NiskBuild&apos;s AI writes working apps from a plain-English prompt — then hands you
                the actual source code. No lock-in, no black box, no &ldquo;export&rdquo; that
                doesn&apos;t really export.
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <StartCta isLoggedIn={isLoggedIn} />
                <a
                  href="#how-it-works"
                  className="btn-secondary px-8 py-3 rounded-xl font-medium text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--copper-primary)]"
                >
                  See how it works
                </a>
              </div>
            </div>
            <LandingV2HeroDemo />
          </div>
        </div>
      </section>

      {/* 2. THE DIFFERENCE */}
      <section id="difference" className="py-20 px-4 bg-nisk-surface scroll-mt-28">
        <div className="max-w-5xl mx-auto">
          <div className="grid md:grid-cols-[1fr_minmax(10rem,14rem)] gap-8 md:gap-10 items-start mb-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--copper-melt)] mb-3">
                Why NiskBuild
              </p>
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-5 text-[var(--nisk-color)]">
                Most AI builders rent you an app. We hand you the keys.
              </h2>
              <p className="text-nisk-muted text-base md:text-lg leading-relaxed max-w-3xl">
                Type a prompt into most AI app builders, and what you get back lives on their platform,
                under their terms. Stop paying, and it&apos;s gone. NiskBuild works differently. Every
                app you build comes with clean, exportable code — HTML, CSS, JavaScript you can open,
                edit, host anywhere, or hand to a developer. If you ever leave NiskBuild, your apps
                don&apos;t leave with us.
              </p>
            </div>
            <AtmosphereImage
              src="/images/landing/section-circuit-macro.jpg"
              alt=""
              sizes="(max-width: 768px) 56vw, 14rem"
              className="relative aspect-square w-36 sm:w-44 md:w-full mx-auto md:mx-0 rounded-2xl border border-[var(--border)] shadow-[0_16px_40px_-18px_var(--copper-glow)]"
            />
          </div>

          <div className="rounded-2xl border border-[var(--border)] overflow-hidden bg-[var(--card-bg)]">
            <div className="grid grid-cols-2 border-b border-[var(--border)]">
              <div className="px-4 md:px-6 py-3 text-xs font-semibold uppercase tracking-wider text-nisk-muted">
                Other builders
              </div>
              <div className="px-4 md:px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--copper-melt)] border-l border-[var(--border)] bg-[var(--copper-glow)]">
                NiskBuild
              </div>
            </div>
            {COMPARISON_ROWS.map((row) => (
              <div
                key={row.other}
                className="grid grid-cols-2 border-b border-[var(--border)] last:border-b-0"
              >
                <div className="px-4 md:px-6 py-4 text-sm text-nisk-muted leading-relaxed">
                  {row.other}
                </div>
                <div className="px-4 md:px-6 py-4 text-sm text-[var(--nisk-color)] leading-relaxed border-l border-[var(--border)] font-medium">
                  {row.ours}
                </div>
              </div>
            ))}
          </div>

          <p className="mt-8 text-center text-[var(--nisk-color)] font-medium text-base md:text-lg">
            Build fast with AI. Leave whenever you want, with everything you made.
          </p>
        </div>
      </section>

      {/* 3. HOW IT WORKS */}
      <section id="how-it-works" className="py-20 px-4 scroll-mt-28">
        <div className="max-w-5xl mx-auto">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--copper-melt)] mb-3">
            From idea to app
          </p>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-8 text-[var(--nisk-color)] max-w-2xl">
            Four steps. No code required — unless you want it.
          </h2>
          <AtmosphereImage
            src="/images/landing/features-circuit-board.jpg"
            alt=""
            sizes="(max-width: 768px) 100vw, 64rem"
            className="relative mb-12 aspect-[16/7] sm:aspect-[16/6] w-full rounded-2xl border border-[var(--border)] shadow-[0_16px_40px_-18px_var(--copper-glow)]"
            imageClassName="object-center"
          />

          <ol className="space-y-0">
            {HOW_STEPS.map((step, i) => (
              <li
                key={step.n}
                className="grid md:grid-cols-[4rem_1fr] gap-4 md:gap-8 py-6 border-t border-[var(--border)] last:border-b"
              >
                <div className="flex md:flex-col items-baseline md:items-start gap-3 md:gap-1">
                  <span
                    className="text-3xl md:text-4xl font-bold tabular-nums leading-none"
                    style={{
                      background: 'var(--build-gradient)',
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      backgroundClip: 'text',
                    }}
                  >
                    {step.n}
                  </span>
                  {i < HOW_STEPS.length - 1 && (
                    <span className="hidden md:block w-px h-8 ml-3 bg-[var(--border)]" aria-hidden />
                  )}
                </div>
                <div>
                  <h3 className="text-lg md:text-xl font-semibold mb-2 text-[var(--nisk-color)]">
                    {step.title}
                  </h3>
                  <p className="text-nisk-muted text-sm md:text-base leading-relaxed max-w-2xl">
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 4. PROOF */}
      <section id="proof" className="py-20 px-4 bg-nisk-surface scroll-mt-28">
        <div className="max-w-6xl mx-auto">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--copper-melt)] mb-3">
            See what it builds
          </p>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-10 text-[var(--nisk-color)] max-w-2xl">
            Three prompts. Three completely different apps.
          </h2>

          <div className="grid md:grid-cols-3 gap-5">
            {PROOF_CARDS.map((card) => (
              <article
                key={card.prompt}
                className="rounded-2xl border border-[var(--border)] overflow-hidden bg-[var(--card-bg)] flex flex-col"
              >
                <div className="aspect-[16/10] relative bg-[var(--iron-mid)]">
                  <Image
                    src={card.src}
                    alt={`NiskBuild preview for prompt: ${card.prompt}`}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover object-top"
                    priority={false}
                  />
                </div>
                <div className="p-4 md:p-5 flex-1 flex flex-col">
                  <p className="text-[10px] uppercase tracking-wider text-[var(--muted)] mb-2 font-semibold">
                    Prompt
                  </p>
                  <p
                    className="text-sm font-medium leading-snug"
                    style={{ color: 'var(--nisk-color)' }}
                  >
                    &ldquo;{card.prompt}&rdquo;
                  </p>
                  <div
                    className="mt-4 h-1 w-10 rounded-full"
                    style={{ backgroundColor: card.accent }}
                    aria-hidden
                  />
                </div>
              </article>
            ))}
          </div>

          <p className="mt-8 text-center text-nisk-muted text-sm md:text-base">
            No two NiskBuild apps look the same — because no two ideas are the same.
          </p>
        </div>
      </section>

      {/* 5. PLANS TEASER */}
      <section id="plans" className="py-20 px-4 scroll-mt-28">
        <div className="max-w-5xl mx-auto">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--copper-melt)] mb-3 text-center">
            Simple pricing
          </p>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-3 text-center text-[var(--nisk-color)]">
            Start free. Upgrade when you&apos;re ready.
          </h2>
          <p className="text-nisk-muted text-center mb-12 max-w-xl mx-auto text-sm md:text-base">
            Every plan includes cloud AI credits you can spend on any model — pick speed or
            premium quality per generation. Higher tiers unlock clean exports, marketplace
            access, and room to scale.
          </p>

          <div className="grid md:grid-cols-3 gap-4 md:gap-5">
            {teaserTiers.map((tier) => (
              <div
                key={tier.name}
                className={`rounded-2xl border p-5 md:p-6 flex flex-col ${
                  tier.highlighted
                    ? 'border-[var(--copper-primary)] bg-[var(--copper-glow)] shadow-[0_12px_40px_-16px_var(--copper-glow)]'
                    : 'border-[var(--border)] bg-[var(--card-bg)]'
                }`}
              >
                <h3 className="text-lg font-semibold text-[var(--nisk-color)] mb-1">{tier.name}</h3>
                <p className="text-nisk-muted text-xs mb-4">{tier.description}</p>
                <p className="mb-4">
                  <span className="text-3xl font-bold text-[var(--nisk-color)]">{tier.price}</span>
                  <span className="text-nisk-muted text-sm">{tier.period}</span>
                </p>
                <ul className="space-y-2 text-sm text-nisk-muted flex-1 mb-5">
                  {tier.features.slice(0, 4).map((f) => (
                    <li key={f} className="flex gap-2 leading-snug">
                      <span className="text-[var(--copper-melt)] shrink-0" aria-hidden>
                        ·
                      </span>
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <Link
                  href={tier.tier ? `/pricing` : isLoggedIn ? '/builder' : '/signup'}
                  className={`text-center text-sm font-semibold py-2.5 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--copper-primary)] ${
                    tier.highlighted
                      ? 'btn-primary'
                      : 'btn-secondary'
                  }`}
                >
                  {tier.buttonText}
                </Link>
              </div>
            ))}
          </div>

          <p className="text-center mt-8">
            <Link
              href="/pricing/compare"
              className="text-[var(--copper-melt)] hover:text-[var(--copper-light)] font-medium text-sm underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--copper-primary)] rounded"
            >
              See the full plan comparison →
            </Link>
          </p>
        </div>
      </section>

      {/* 5b. AGENCIES & PLATFORMS */}
      <section id="agencies" className="py-20 px-4 bg-nisk-surface scroll-mt-28">
        <div className="max-w-5xl mx-auto">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--copper-melt)] mb-3 text-center">
            For agencies &amp; platforms
          </p>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-5 text-center text-[var(--nisk-color)] max-w-3xl mx-auto">
            Build a business on top of NiskBuild
          </h2>
          <p className="text-nisk-muted text-center mb-12 max-w-3xl mx-auto text-sm md:text-base leading-relaxed">
            Running an agency, or want to offer AI app-building under your own brand? White-Label
            gives you custom domains and your own branding on every project you ship for clients.
            Scale and Team Enterprise add the infrastructure, collaboration tools, and support for
            growing teams. For organizations that need dedicated infrastructure and custom terms,
            Sovereign is built for you.
          </p>

          <div className="grid md:grid-cols-3 gap-4 md:gap-5 mb-10">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card-bg)] p-5 md:p-6 flex flex-col">
              <h3 className="text-lg font-semibold text-[var(--nisk-color)] mb-1">White-Label</h3>
              <p className="mb-3">
                <span className="text-2xl font-bold text-[var(--nisk-color)]">$1,199</span>
                <span className="text-nisk-muted text-sm">/month</span>
              </p>
              <p className="text-sm text-nisk-muted leading-relaxed flex-1">
                Your brand, your domains, powered by NiskBuild underneath.
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card-bg)] p-5 md:p-6 flex flex-col">
              <h3 className="text-lg font-semibold text-[var(--nisk-color)] mb-1">Team Enterprise</h3>
              <p className="mb-3">
                <span className="text-2xl font-bold text-[var(--nisk-color)]">$1,999</span>
                <span className="text-nisk-muted text-sm">/month</span>
              </p>
              <p className="text-sm text-nisk-muted leading-relaxed flex-1">
                Built for growing teams who need more seats, more support, and more control.
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card-bg)] p-5 md:p-6 flex flex-col">
              <h3 className="text-lg font-semibold text-[var(--nisk-color)] mb-1">Sovereign</h3>
              <p className="mb-3">
                <span className="text-2xl font-bold text-[var(--nisk-color)]">Custom</span>
              </p>
              <p className="text-sm text-nisk-muted leading-relaxed flex-1">
                Dedicated infrastructure and custom terms for organizations with specific
                requirements. Contact us to talk through your needs.
              </p>
            </div>
          </div>

          <p className="text-center">
            <Link
              href="/pricing/compare"
              className="text-[var(--copper-melt)] hover:text-[var(--copper-light)] font-medium text-sm underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--copper-primary)] rounded"
            >
              See the full plan comparison →
            </Link>
          </p>
        </div>
      </section>

      {/* 6. FAQ — same questions as /landing (PRICING_FAQ) */}
      <section id="faq" className="py-20 px-4 scroll-mt-28">
        <div className="max-w-3xl mx-auto">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--copper-melt)] mb-3 text-center">
            FAQ
          </p>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-10 text-center text-[var(--nisk-color)]">
            Common questions
          </h2>
          <div className="space-y-2">
            {PRICING_FAQ.map((faq) => (
              <details
                key={faq.q}
                className="rounded-xl border border-[var(--border)] bg-[var(--card-bg)] group"
              >
                <summary className="cursor-pointer p-4 font-medium text-[var(--nisk-color)] hover:text-[var(--copper-melt)] transition-colors list-none flex justify-between items-center gap-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--copper-primary)] rounded-xl">
                  {faq.q}
                  <span className="text-nisk-muted group-open:rotate-180 transition-transform shrink-0">
                    ▾
                  </span>
                </summary>
                <p className="px-4 pb-4 text-nisk-muted text-sm leading-relaxed">{faq.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* 7. CONTACT — same ContactForm → /api/support/contact as /landing */}
      <section id="contact" className="py-20 px-4 bg-nisk-surface scroll-mt-28">
        <div className="max-w-xl mx-auto">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--copper-melt)] mb-3 text-center">
            Contact
          </p>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-3 text-center text-[var(--nisk-color)]">
            Contact us
          </h2>
          <p className="text-nisk-muted text-center mb-8 text-sm">
            All inquiries go through our team. Pro plans get a full ticket portal in the dashboard.
          </p>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card-bg)] p-6 md:p-8">
            <ContactForm variant="landing" />
          </div>
        </div>
      </section>

      {/* 8. FINAL CTA */}
      <section className="py-20 px-4">
        <div className="max-w-2xl mx-auto text-center">
          <div
            className="h-[3px] w-16 mx-auto mb-8 rounded-full"
            style={{ background: 'var(--build-gradient)' }}
            aria-hidden
          />
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-4 text-[var(--nisk-color)]">
            Build your first app in the next five minutes.
          </h2>
          <p className="text-nisk-muted text-base md:text-lg mb-8 leading-relaxed">
            No credit card. No commitment. Just describe what you want, and see what NiskBuild
            builds.
          </p>
          <StartCta isLoggedIn={isLoggedIn} label="Start free" />
          <p className="mt-5 text-xs md:text-sm text-nisk-muted">
            Your code is always yours — even if you stop using NiskBuild.
          </p>
        </div>
      </section>

      <footer className="py-10 px-4 border-t border-[var(--border)]">
        <div className="max-w-6xl mx-auto text-center">
          <NiskBuildLogo variant="lockup" size="lg" href="/landing-v2" />
          <div className="flex justify-center flex-wrap gap-5 text-sm text-nisk-muted mt-5 mb-4">
            {FOOTER_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="hover:text-[var(--primary)] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--copper-primary)] rounded"
              >
                {link.label}
              </Link>
            ))}
          </div>
          <FollowUsLinks className="mb-4" />
          <p className="text-nisk-muted text-xs">© 2026 NiskBuild. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
