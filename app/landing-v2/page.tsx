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
import { LAUNCH_PROMO, isLaunchPromoOpen } from '@/lib/launch-promo';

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
    src: '/images/proof/dental-clinic.jpg',
    accent: '#2d6a5a',
  },
  {
    prompt: 'a vintage/retro shop',
    label: 'Retail',
    src: '/images/proof/vintage-shop.jpg',
    accent: '#964B00',
  },
  {
    prompt: 'SaaS analytics dashboard',
    label: 'Product',
    src: '/images/proof/analytics-dashboard.jpg',
    accent: '#2F80ED',
  },
] as const;

const TEASER_TIER_KEYS = ['Starter', 'Key', 'Pro Worker'] as const;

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
      <section className="theme-forge forge-grid relative pt-32 md:pt-40 pb-20 md:pb-28 px-4 overflow-hidden">
        <AtmosphereImage
          src="/images/landing/hero-circuit-glow.jpg"
          alt=""
          priority
          sizes="100vw"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.16]"
          imageClassName="object-center grayscale sepia"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-24 -z-10 h-[28rem] w-[46rem] max-w-[140vw] -translate-x-1/2 rounded-full blur-3xl"
          style={{ background: 'radial-gradient(closest-side, rgba(214,134,58,0.38), transparent)' }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-40"
          style={{ background: 'linear-gradient(to bottom, transparent, #110d09)' }}
        />
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="mx-auto max-w-3xl text-center mb-12 md:mb-16">
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-white/5 px-4 py-1.5 text-xs md:text-sm font-medium text-[var(--copper-melt)] backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--copper-melt)] animate-pulse" aria-hidden />
              Describe it. Build it. Own it.
            </span>
            <h1 className="mt-7 text-4xl sm:text-5xl lg:text-[4rem] font-bold tracking-tight leading-[1.06] text-[var(--nisk-color)]">
              Describe your app.{' '}
              <span className="text-gradient-forge">Get real code.</span> Keep it forever.
            </h1>
            <p className="mt-6 text-base md:text-lg text-nisk-muted leading-relaxed max-w-2xl mx-auto">
              NiskBuild&apos;s AI writes working websites, web apps, mobile-ready PWAs and games
              from a plain-English prompt — then hands you the actual source code. Own your code,
              not a subscription to your own idea. No lock-in, no black box, no
              &ldquo;export&rdquo; that doesn&apos;t really export.
            </p>
            <div className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
              <StartCta isLoggedIn={isLoggedIn} />
              <a
                href="#how-it-works"
                className="btn-secondary px-8 py-3 rounded-xl font-medium text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--copper-primary)]"
              >
                See how it works
              </a>
            </div>
            {isLaunchPromoOpen() && process.env.NEXT_PUBLIC_LAUNCH_PROMO_ACTIVE === '1' ? (
              <p className="mt-6 inline-flex flex-wrap items-center justify-center gap-x-2 rounded-full border border-[var(--border)] bg-white/5 px-4 py-2 text-xs md:text-sm text-[var(--copper-melt)]">
                <strong>Launch offer:</strong> {LAUNCH_PROMO.percentOff}% off your first{' '}
                {LAUNCH_PROMO.months} months on Starter, Creator and Basic · until{' '}
                {LAUNCH_PROMO.endLabel} · first {LAUNCH_PROMO.maxRedemptions} only
              </p>
            ) : null}
            <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs md:text-sm text-nisk-muted">
              {['Real source code', 'No lock-in', 'Live preview as it builds'].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <span className="text-[var(--copper-melt)]" aria-hidden>✓</span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="max-w-4xl mx-auto">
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
      <section id="how-it-works" className="py-24 px-4 scroll-mt-28">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--copper-melt)] mb-3">
              From idea to app
            </p>
            <h2 className="text-3xl md:text-5xl font-bold tracking-tight text-[var(--nisk-color)] leading-[1.1]">
              Four steps. No code required — unless you want it.
            </h2>
          </div>

          <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
            {HOW_STEPS.map((step) => (
              <li
                key={step.n}
                className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card-bg)] p-6 pt-7 shadow-[0_18px_40px_-26px_rgba(60,40,20,0.45)] transition-transform duration-200 hover:-translate-y-1"
              >
                <span
                  className="absolute inset-x-0 top-0 h-[3px]"
                  style={{ background: 'var(--build-gradient)' }}
                  aria-hidden
                />
                <span
                  className="mb-5 grid h-10 w-10 place-items-center rounded-xl text-base font-bold text-white shadow-[0_8px_20px_-8px_rgba(154,90,30,0.8)]"
                  style={{ background: 'var(--build-gradient)' }}
                >
                  {step.n}
                </span>
                <h3 className="text-lg font-semibold mb-2 text-[var(--nisk-color)]">{step.title}</h3>
                <p className="text-nisk-muted text-sm leading-relaxed">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 4. PROOF */}
      <section id="proof" className="theme-forge forge-grid py-24 px-4 scroll-mt-28 overflow-hidden">
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--copper-melt)] mb-3">
              See what it builds
            </p>
            <h2 className="text-3xl md:text-5xl font-bold tracking-tight text-[var(--nisk-color)] leading-[1.1]">
              Three prompts. <span className="text-gradient-forge">Three completely different apps.</span>
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6 md:gap-7">
            {PROOF_CARDS.map((card, i) => (
              <article
                key={card.prompt}
                className="forge-card p-3 md:p-3.5 flex flex-col"
                style={{ ['--proof-accent' as string]: card.accent }}
              >
                {/* prompt bubble */}
                <div className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-black/30 px-3.5 py-3 mb-3">
                  <span
                    className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md text-[11px] font-bold text-[#1a1511]"
                    style={{ background: 'var(--build-gradient)' }}
                    aria-hidden
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-[var(--copper-melt)] font-semibold mb-0.5">
                      Prompt
                    </p>
                    <p className="font-mono text-[13px] leading-snug text-[var(--nisk-color)]">
                      &ldquo;{card.prompt}&rdquo;
                    </p>
                  </div>
                </div>

                {/* browser frame */}
                <div className="rounded-xl overflow-hidden border border-white/10 bg-[#0e0b08] flex-1 flex flex-col">
                  <div className="flex items-center gap-1.5 px-3 py-2 border-b border-white/10 bg-white/[0.04]">
                    <span className="h-2 w-2 rounded-full bg-[#ff6b5f]/80" aria-hidden />
                    <span className="h-2 w-2 rounded-full bg-[#ffbd4a]/80" aria-hidden />
                    <span className="h-2 w-2 rounded-full bg-[#2fd36b]/80" aria-hidden />
                    <span className="ml-2 flex-1 truncate rounded-md bg-black/30 px-2 py-0.5 text-[10px] font-mono text-[var(--muted)]">
                      live preview
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-[#1a1511]"
                      style={{ background: card.accent === '#964B00' ? '#e0a766' : card.accent === '#2d6a5a' ? '#7fd1b8' : '#8fbaff' }}
                    >
                      {card.label}
                    </span>
                  </div>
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
                </div>
              </article>
            ))}
          </div>

          <p className="mt-12 text-center text-nisk-muted text-sm md:text-base">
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
                className={`rounded-2xl border p-5 md:p-6 flex flex-col transition-transform duration-200 hover:-translate-y-1 ${
                  tier.highlighted
                    ? 'theme-forge border-[var(--copper-primary)] shadow-[0_28px_70px_-26px_rgba(196,122,52,0.65)] md:-translate-y-2 hover:md:-translate-y-3'
                    : 'border-[var(--border)] bg-[var(--card-bg)] shadow-[0_12px_30px_-20px_rgba(60,40,20,0.35)]'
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
      <section id="agencies" className="theme-forge py-24 px-4 scroll-mt-28">
        <div className="max-w-5xl mx-auto">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--copper-melt)] mb-3 text-center">
            For freelancers, agencies &amp; platforms
          </p>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-5 text-center text-[var(--nisk-color)] max-w-3xl mx-auto">
            Build it. Own it. Sell it.
          </h2>
          <p className="text-nisk-muted text-center mb-12 max-w-3xl mx-auto text-sm md:text-base leading-relaxed">
            Build client apps in minutes, deliver them under your own name, and keep every line of
            code. Running an agency, or want to offer AI app-building under your own brand? White-Label
            gives you custom domains and your own branding on every project you ship for clients.
            Scale and Team Enterprise add the infrastructure, collaboration tools, and support for
            growing teams. For organizations that need dedicated infrastructure and custom terms,
            Sovereign is built for you.
          </p>

          <div className="grid md:grid-cols-3 gap-4 md:gap-5 mb-10">
            <div className="forge-card p-6 flex flex-col">
              <h3 className="text-lg font-semibold text-[var(--nisk-color)] mb-1">White-Label</h3>
              <p className="mb-3">
                <span className="text-2xl font-bold text-[var(--nisk-color)]">$1,199</span>
                <span className="text-nisk-muted text-sm">/month</span>
              </p>
              <p className="text-sm text-nisk-muted leading-relaxed flex-1">
                Your brand, your domains, powered by NiskBuild underneath.
              </p>
            </div>
            <div className="forge-card p-6 flex flex-col">
              <h3 className="text-lg font-semibold text-[var(--nisk-color)] mb-1">Team Enterprise</h3>
              <p className="mb-3">
                <span className="text-2xl font-bold text-[var(--nisk-color)]">$1,999</span>
                <span className="text-nisk-muted text-sm">/month</span>
              </p>
              <p className="text-sm text-nisk-muted leading-relaxed flex-1">
                Built for growing teams who need more seats, more support, and more control.
              </p>
            </div>
            <div className="forge-card p-6 flex flex-col">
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

      {/* 5c. BRING YOUR OWN KEY */}
      <section id="bring-your-key" className="py-20 px-4 scroll-mt-28">
        <div className="max-w-3xl mx-auto text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--copper-melt)] mb-3">
            Bring your own key
          </p>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-5 text-[var(--nisk-color)]">
            Bring your key. Pay the provider. Take your code home.
          </h2>
          <p className="text-nisk-muted text-sm md:text-base leading-relaxed mb-6">
            On Starter, Key and Pro Worker and above, connect your own OpenAI or Anthropic API key. Builds
            that run on your key use none of your NiskBuild credits, and you pay the provider&apos;s
            own price directly — no markup from us. As a rough guide, one generation costs from a
            few cents to around 25 cents at provider list prices, depending on the model you pick.
          </p>
          <p className="text-nisk-muted text-xs leading-relaxed">
            Estimates only — your real cost depends on the model, the size of your prompt and the
            provider&apos;s current prices. DeepSeek, Gemini and Grok models always use NiskBuild
            credits.
          </p>
        </div>
      </section>

      {/* 5d. WE DO IT FOR YOU */}
      <section id="done-for-you" className="theme-forge py-24 px-4 scroll-mt-28">
        <div className="max-w-3xl mx-auto text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--copper-melt)] mb-3">
            We do it for you
          </p>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-5 text-[var(--nisk-color)]">
            No time? We&apos;ll build it for you.
          </h2>
          <p className="text-nisk-muted text-sm md:text-base leading-relaxed mb-8">
            Too busy to build it yourself? Send us your brief — what the app should do, who it is
            for and when you need it. The NiskBuild team builds it on the same platform and hands
            you the code. You still own it.
          </p>
          <a
            href="#contact"
            className="btn-primary inline-block px-8 py-3 rounded-xl font-semibold"
          >
            Send us your brief →
          </a>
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
            Send us your brief
          </h2>
          <p className="text-nisk-muted text-center mb-8 text-sm">
            Want something built for you, or have a question? Tell us below. All inquiries go
            through our team. Pro plans get a full ticket portal in the dashboard.
          </p>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card-bg)] p-6 md:p-8">
            <ContactForm variant="landing" defaultCategory="sales" />
          </div>
        </div>
      </section>

      {/* 8. FINAL CTA */}
      <section className="theme-forge forge-grid py-24 px-4 overflow-hidden">
        <div className="max-w-2xl mx-auto text-center relative z-10">
          <div
            className="h-[3px] w-16 mx-auto mb-8 rounded-full"
            style={{ background: 'var(--build-gradient)' }}
            aria-hidden
          />
          <h2 className="text-3xl md:text-5xl font-bold tracking-tight mb-5 text-[var(--nisk-color)] leading-[1.1]">
            Build your first app in the{' '}
            <span className="text-gradient-forge">next five minutes.</span>
          </h2>
          <p className="text-nisk-muted text-base md:text-lg mb-9 leading-relaxed">
            No credit card. No commitment. Just describe what you want, and see what NiskBuild
            builds.
          </p>
          <StartCta isLoggedIn={isLoggedIn} label="Start free" />
          <p className="mt-6 text-xs md:text-sm text-nisk-muted">
            Your code is always yours — even if you stop using NiskBuild.
          </p>
        </div>
      </section>

      <footer className="theme-forge py-12 px-4 border-t border-[var(--border)]">
        <div className="max-w-6xl mx-auto text-center">
          <NiskBuildLogo variant="lockup" size="lg" href="/landing-v2" />
          <div className="flex justify-center flex-wrap gap-x-6 gap-y-2 text-sm text-nisk-muted mt-6 mb-5">
            {FOOTER_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="hover:text-[var(--copper-melt)] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--copper-primary)] rounded"
              >
                {link.label}
              </Link>
            ))}
          </div>
          <FollowUsLinks className="mb-5" />
          <p className="text-nisk-muted text-xs">© 2026 NiskBuild. All rights reserved.</p>
          <p className="text-nisk-muted text-xs mt-1">Built by NiskBuild</p>
        </div>
      </footer>
    </div>
  );
}
