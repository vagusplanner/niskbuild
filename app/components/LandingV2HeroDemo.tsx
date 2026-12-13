'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

const PROMPT =
  'A booking site for my dental clinic — calm, trustworthy, same-day appointments.';

const STEPS = [
  { label: 'Planning pages and layout', at: 1900 },
  { label: 'Writing HTML structure', at: 2700 },
  { label: 'Styling with Tailwind', at: 4300 },
  { label: 'Adding same-day booking form', at: 6100 },
  { label: 'Optimising for mobile', at: 7700 },
] as const;

const DONE_AT = 9200;
const LOOP_MS = 14500;

const CODE_LINES = [
  '<!DOCTYPE html>',
  '<html lang="en">',
  '<head><title>Northside Dental</title></head>',
  '<body class="bg-[#f3f8f7] text-[#12302b]">',
  '  <nav class="flex justify-between px-12 py-5">',
  '    <a class="font-bold text-[#0d4f45]">Northside Dental</a>',
  '    <button class="rounded-xl bg-[#0d6b5c] px-5 py-3">Book</button>',
  '  </nav>',
  '  <section class="grid lg:grid-cols-2 gap-12">',
  '    <h1 class="text-6xl font-bold">Calm, careful dentistry</h1>',
  '    <p>Same-day appointments, evenings and weekends.</p>',
  '    <div id="booking" class="rounded-2xl bg-white p-6">',
  '      <h3>Pick a time today</h3>',
  '      <button>09:30</button> <button>12:15</button>',
  '    </div>',
  '  </section>',
  '  <footer>Open 7 days · 8am – 8pm</footer>',
  '</body></html>',
];

function colorize(line: string): ReactNode[] {
  const parts = line.split(/(<\/?[a-zA-Z0-9]+|\/?>|"[^"]*"|[a-z-]+=)/g);
  return parts.map((part, i) => {
    if (!part) return null;
    let cls = 'text-[#c9bba6]';
    if (/^<\/?[a-zA-Z0-9]+$|^\/?>$/.test(part)) cls = 'text-[#e6b06e]';
    else if (/^"/.test(part)) cls = 'text-[#8fd0b4]';
    else if (/^[a-z-]+=$/.test(part)) cls = 'text-[#9fb4ff]';
    return (
      <span key={i} className={cls}>
        {part}
      </span>
    );
  });
}

/** Fade + rise helper for sections of the preview as they get "built". */
function Reveal({ on, children, className = '' }: { on: boolean; children: ReactNode; className?: string }) {
  return (
    <div
      className={`transition-all duration-700 ease-out ${className}`}
      style={{
        opacity: on ? 1 : 0,
        transform: on ? 'translateY(0)' : 'translateY(14px)',
        filter: on ? 'none' : 'blur(3px)',
      }}
    >
      {children}
    </div>
  );
}

/** The finished site, drawn at a fixed 960px design width and scaled to fit. */
function DentalPreview({ t }: { t: number }) {
  const shell = t > 2400;
  const nav = t > 3300;
  const copy = t > 4200;
  const visual = t > 5200;
  const card = t > 6700;
  const strip = t > 7900;
  return (
    <div className="w-[960px] h-[600px] bg-[#f3f8f7] text-[#12302b] font-sans overflow-hidden relative">
      <Reveal on={nav}>
        <div className="h-[64px] bg-white border-b border-[#dcebe7] px-12 flex items-center justify-between">
          <div className="flex items-center gap-2.5 font-bold text-[18px] text-[#0d4f45] tracking-tight">
            <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-gradient-to-br from-[#1f9d87] to-[#0d4f45] text-white text-[15px]">
              ✚
            </span>
            Northside Dental
          </div>
          <div className="flex gap-7 text-[13px] font-medium text-[#3c5d57]">
            <span>Treatments</span>
            <span>Our team</span>
            <span>Pricing</span>
          </div>
          <span className="rounded-[10px] bg-[#0d6b5c] px-4 py-2.5 text-[13px] font-semibold text-white shadow-[0_10px_22px_-10px_#0d6b5c]">
            Book appointment
          </span>
        </div>
      </Reveal>

      <div className="grid grid-cols-[1.1fr_1fr] gap-10 px-12 pt-10">
        <Reveal on={copy}>
          <span className="inline-flex items-center gap-2 rounded-full bg-[#dff3ee] px-3.5 py-1.5 text-[11px] font-semibold text-[#0d6b5c]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1f9d87]" />
            Accepting new patients · same-day slots
          </span>
          <h3 className="mt-4 text-[44px] leading-[1.05] font-bold tracking-[-0.035em] text-[#0b3a33]">
            Calm, careful dentistry <span className="text-[#1f9d87]">close to home.</span>
          </h3>
          <p className="mt-4 max-w-[380px] text-[14px] leading-relaxed text-[#4a6a64]">
            Gentle check-ups, whitening and emergency care from a team that listens. Book online in
            under a minute.
          </p>
          <div className="mt-6 flex gap-3">
            <span className="rounded-[10px] bg-[#0d6b5c] px-5 py-3 text-[13px] font-semibold text-white">
              Book a same-day visit
            </span>
            <span className="rounded-[10px] border border-[#bfdcd5] bg-white px-5 py-3 text-[13px] font-semibold text-[#0d4f45]">
              View treatments
            </span>
          </div>
        </Reveal>

        <div className="relative h-[380px]">
          <Reveal on={visual} className="absolute inset-0">
            <div className="absolute inset-0 overflow-hidden rounded-[26px] bg-gradient-to-br from-[#c9ebe3] via-[#8fd0c0] to-[#4eb6a0] shadow-[0_30px_60px_-34px_#0d4f45]">
              <div className="absolute left-[28%] top-[12%] h-[220px] w-[220px] rounded-full bg-white/35" />
              <svg viewBox="0 0 200 200" className="absolute left-[30%] top-[16%] h-[190px] w-[190px]">
                <path
                  d="M60 70c0-18 14-26 28-22 6 2 8 3 12 3s6-1 12-3c14-4 28 4 28 22 0 14-6 22-10 36-3 10-4 36-12 36-6 0-7-18-18-18s-12 18-18 18c-8 0-9-26-12-36-4-14-10-22-10-36z"
                  fill="#fff"
                />
              </svg>
              <div className="absolute right-3 top-4 flex items-center gap-2.5 rounded-[14px] bg-white px-3.5 py-2.5 shadow-lg">
                <span className="h-8 w-8 rounded-full bg-gradient-to-br from-[#ffd9a0] to-[#f0a35a]" />
                <span className="text-[11px] leading-tight">
                  <b className="block text-[12px]">&ldquo;Painless and so friendly.&rdquo;</b>
                  <span className="text-[#f4a62a]">★★★★★</span> <span className="text-[#6a8680]">Sarah</span>
                </span>
              </div>
            </div>
          </Reveal>
          <Reveal on={card} className="absolute -left-6 bottom-4 w-[250px]">
            <div className="rounded-[18px] bg-white p-4 shadow-[0_26px_50px_-24px_rgba(13,79,69,.55)]">
              <div className="mb-2.5 text-[12px] font-bold">Pick a time today</div>
              <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] font-semibold">
                {['09:30', '11:00', '12:15', '14:00', '15:45', '17:30'].map((s) => (
                  <span
                    key={s}
                    className={`rounded-lg border px-0 py-2 ${
                      s === '12:15'
                        ? 'border-[#0d6b5c] bg-[#0d6b5c] text-white'
                        : 'border-[#cfe5df] text-[#25584f]'
                    }`}
                  >
                    {s}
                  </span>
                ))}
              </div>
              <div className="mt-3 rounded-lg bg-[#0d6b5c] py-2.5 text-center text-[12px] font-semibold text-white">
                Confirm 12:15 →
              </div>
            </div>
          </Reveal>
        </div>
      </div>

      <Reveal on={strip} className="absolute inset-x-12 bottom-6">
        <div className="grid grid-cols-4 gap-3 text-[12px] font-semibold">
          {['Check-ups & hygiene', 'Teeth whitening', 'Invisalign', 'Emergency care'].map((x) => (
            <div key={x} className="rounded-[14px] border border-[#dcebe7] bg-white px-4 py-3.5">
              {x}
            </div>
          ))}
        </div>
      </Reveal>

      {!shell && <div className="absolute inset-0 animate-pulse bg-[#e8f0ee]" />}
    </div>
  );
}

/**
 * Animated product demo: prompt → build steps → live preview assembling → ready.
 * Everything is derived from one clock so the sequence always stays in sync.
 */
export default function LandingV2HeroDemo() {
  const [t, setT] = useState(0);
  const [scale, setScale] = useState(0.7);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reduce =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setT(DONE_AT + 800);
      return;
    }
    const start = performance.now();
    const id = window.setInterval(() => {
      setT((performance.now() - start) % LOOP_MS);
    }, 70);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    const update = () => setScale(el.clientWidth / 960);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const promptChars = Math.min(PROMPT.length, Math.floor(t / 24));
  const done = t >= DONE_AT;
  const progress = Math.min(1, Math.max(0, (t - 1500) / (DONE_AT - 1500)));
  const codeCount = Math.max(0, Math.min(CODE_LINES.length, Math.floor((t - 2300) / 380)));
  const codeWindow = CODE_LINES.slice(Math.max(0, codeCount - 5), codeCount);
  const firstCodeIdx = Math.max(0, codeCount - 5);

  return (
    <div
      className="relative rounded-2xl overflow-hidden border border-[rgba(212,154,92,0.3)] bg-[#17120d] shadow-[0_40px_90px_-30px_rgba(214,134,58,0.5)]"
      aria-hidden="true"
    >
      <div className="h-[3px] w-full" style={{ background: 'var(--build-gradient)' }} />

      {/* window chrome */}
      <div className="flex items-center gap-3 border-b border-white/10 bg-white/[0.03] px-4 py-2.5">
        <span className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff6b5f]/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#ffbd4a]/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#2fd36b]/80" />
        </span>
        <span className="mx-auto rounded-md bg-black/30 px-3 py-1 font-mono text-[11px] text-[#b3a590]">
          NiskBuild · northside-dental
        </span>
        <span
          className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
            done ? 'bg-[#123524] text-[#5fe0a0]' : 'bg-[#3a2a15] text-[#f0b574]'
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${done ? 'bg-[#5fe0a0]' : 'bg-[#f0b574] animate-pulse'}`} />
          {done ? 'Ready' : 'Building…'}
        </span>
      </div>

      {/* progress bar */}
      <div className="h-[2px] bg-white/5">
        <div
          className="h-full transition-[width] duration-100"
          style={{ width: `${Math.round(progress * 100)}%`, background: 'var(--build-gradient)' }}
        />
      </div>

      <div className="grid md:grid-cols-[250px_minmax(0,1fr)]">
        {/* chat + steps */}
        <div className="flex flex-col gap-3 border-b border-white/10 p-4 md:border-b-0 md:border-r">
          <div className="rounded-xl rounded-tr-sm bg-[#2a2016] px-3 py-2.5">
            <p className="mb-1 text-[9px] font-semibold uppercase tracking-[0.16em] text-[#e6b06e]">You</p>
            <p className="font-mono text-[12px] leading-relaxed text-[#f4ead8]">
              {PROMPT.slice(0, promptChars)}
              {promptChars < PROMPT.length && (
                <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-[#e6b06e]" />
              )}
            </p>
          </div>

          <div className="space-y-2">
            {STEPS.map((s, i) => {
              const next = STEPS[i + 1]?.at ?? DONE_AT;
              const state = t >= next ? 'done' : t >= s.at ? 'active' : 'idle';
              return (
                <div
                  key={s.label}
                  className={`flex items-center gap-2.5 text-[12px] transition-opacity duration-300 ${
                    state === 'idle' ? 'opacity-25' : 'opacity-100'
                  }`}
                >
                  <span
                    className={`grid h-4 w-4 shrink-0 place-items-center rounded-full text-[9px] font-bold ${
                      state === 'done'
                        ? 'bg-[#5fe0a0] text-[#0c2418]'
                        : state === 'active'
                          ? 'border border-[#e6b06e] text-[#e6b06e]'
                          : 'border border-white/20'
                    }`}
                  >
                    {state === 'done' ? '✓' : state === 'active' ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#e6b06e]" /> : ''}
                  </span>
                  <span className={state === 'active' ? 'text-[#f4ead8]' : 'text-[#b3a590]'}>{s.label}</span>
                </div>
              );
            })}
          </div>

          <div
            className={`mt-auto rounded-xl border px-3 py-2.5 text-[11px] transition-all duration-500 ${
              done
                ? 'border-[#e6b06e]/50 bg-[#e6b06e]/10 text-[#f4ead8] opacity-100'
                : 'border-transparent opacity-0'
            }`}
          >
            <b className="block text-[12px]">Your app is ready.</b>
            Export the full source code or deploy a live preview.
          </div>
        </div>

        {/* live preview + code stream */}
        <div className="relative min-w-0 bg-[#0e0b08] p-3 md:p-4">
          <div className="mb-2 flex items-center justify-between text-[10px] text-[#8f8068]">
            <span className="font-mono">live preview</span>
            <span className="font-mono">{done ? 'index.html · 4.2 kB' : 'index.html'}</span>
          </div>
          <div
            ref={previewRef}
            className="relative w-full overflow-hidden rounded-xl border border-white/10"
            style={{ height: 600 * scale }}
          >
            <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left', width: 960, height: 600 }}>
              <DentalPreview t={t} />
            </div>

            {/* streaming code ticker */}
            <div
              className={`absolute bottom-3 right-3 w-[58%] max-w-[330px] overflow-hidden rounded-lg border border-white/10 bg-[#0b0806]/90 backdrop-blur transition-opacity duration-500 ${
                codeCount > 0 && !done ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <div className="border-b border-white/10 px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider text-[#8f8068]">
                writing index.html
              </div>
              <pre className="px-2.5 py-2 font-mono text-[10px] leading-[1.55]">
                {codeWindow.map((line, i) => (
                  <div key={firstCodeIdx + i} className="whitespace-pre overflow-hidden text-ellipsis">
                    <span className="mr-2 select-none text-[#5d5143]">
                      {String(firstCodeIdx + i + 1).padStart(2, ' ')}
                    </span>
                    {colorize(line)}
                  </div>
                ))}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
