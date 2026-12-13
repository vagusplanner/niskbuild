"use client";

import { useRef, useState } from 'react';
import {
  canUseLocalOllama,
  isPaidAndActive,
  isSandboxTier,
} from '@/lib/tier-config';
import DockPopover from '@/app/components/DockPopover';

export type AiProviderChoice = 'local' | 'cloud';

type AiProviderSelectorProps = {
  tier: string;
  status: string;
  useLocalOllama: boolean;
  onUseLocalOllamaChange: (enabled: boolean) => void;
  onUpgrade: () => void;
  /** Platform owner: never treated as sandbox, cloud is always available. */
  platformOwnerBypass?: boolean;
};

export default function AiProviderSelector({
  tier,
  status,
  useLocalOllama,
  onUseLocalOllamaChange,
  onUpgrade,
  platformOwnerBypass = false,
}: AiProviderSelectorProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const sandbox = !platformOwnerBypass && isSandboxTier(tier);
  const paid = platformOwnerBypass || isPaidAndActive(tier, status);
  const canLocal = platformOwnerBypass || canUseLocalOllama(tier);

  const active: AiProviderChoice =
    sandbox || (useLocalOllama && canLocal) ? 'local' : 'cloud';

  const options: {
    id: AiProviderChoice;
    label: string;
    sub: string;
    locked: boolean;
    lockReason?: string;
  }[] = [
    {
      id: 'local',
      label: 'Local Ollama',
      sub: 'Private · localhost',
      locked: !canLocal && !sandbox,
      lockReason: 'Agency plan',
    },
    {
      id: 'cloud',
      label: paid ? 'Cloud AI' : 'Cloud AI (credits)',
      sub: paid ? 'Model picker + credits' : 'Sandbox trial credits',
      locked: !paid && !sandbox,
      lockReason: 'Pro plan',
    },
  ];

  const activeLabel = options.find((o) => o.id === active)?.label ?? 'Cloud AI';

  const select = (id: AiProviderChoice) => {
    const opt = options.find((o) => o.id === id);
    if (opt?.locked) {
      onUpgrade();
      setOpen(false);
      return;
    }
    if (id === 'local') onUseLocalOllamaChange(true);
    else onUseLocalOllamaChange(false);
    setOpen(false);
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-nisk bg-nisk text-[10px] text-gray-300 hover:border-[var(--accent-cyan)]/50 transition-colors"
        aria-expanded={open}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-cyan)]" />
        <span className="font-medium text-white">{activeLabel}</span>
        <span className="opacity-60">▾</span>
      </button>

      <DockPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={rootRef}
        width={208}
        className="bg-nisk-card"
      >
        <div className="py-1">
          {options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => select(opt.id)}
              className={`w-full text-left px-3 py-2.5 hover:bg-[var(--surface-elevated)] transition-colors ${
                active === opt.id ? 'bg-[var(--accent-cyan)]/10' : ''
              }`}
            >
              <p className="text-xs font-medium text-white flex items-center gap-2">
                {opt.label}
                {opt.locked && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--secondary)]/20 text-[var(--secondary)]">
                    🔒 {opt.lockReason}
                  </span>
                )}
                {active === opt.id && !opt.locked && (
                  <span className="text-[var(--accent-cyan)]">✓</span>
                )}
              </p>
              <p className="text-[10px] text-nisk-muted mt-0.5">{opt.sub}</p>
            </button>
          ))}
        </div>
      </DockPopover>
    </div>
  );
}
