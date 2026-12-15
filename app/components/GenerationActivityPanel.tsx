"use client";

import { useEffect, useRef, useState } from 'react';

export type GenerationActivityStep = {
  id: string;
  label: string;
  source: string;
};

type GenerationActivityPanelProps = {
  activityLog?: string[];
  streamingSteps?: GenerationActivityStep[];
  streamingNarration?: string;
  streamingLine?: string;
  streamingCode?: string;
  showCodeStream?: boolean;
  isGenerating: boolean;
  planMode?: boolean;
  /** When true, omit outer card chrome (used inside PromptBar's dock card). */
  embedded?: boolean;
};

/** Live generation progress — lives in the chat scroll area above the prompt dock. */
export default function GenerationActivityPanel({
  activityLog = [],
  streamingSteps = [],
  streamingNarration,
  streamingLine,
  streamingCode,
  showCodeStream = false,
  isGenerating,
  planMode = false,
  embedded = false,
}: GenerationActivityPanelProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [elapsed, setElapsed] = useState(0);

  // Elapsed timer so a slow reasoning model never looks frozen.
  useEffect(() => {
    if (!isGenerating) return;
    const startedAt = Date.now();
    setElapsed(0);
    const t = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => window.clearInterval(t);
  }, [isGenerating]);
  const hasContent =
    activityLog.length > 0 ||
    streamingSteps.length > 0 ||
    !!streamingNarration ||
    !!streamingLine ||
    (showCodeStream && !!streamingCode) ||
    isGenerating;

  useEffect(() => {
    if (!hasContent) return;
    bottomRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [
    hasContent,
    activityLog.length,
    streamingSteps.length,
    streamingNarration,
    streamingLine,
    streamingCode,
    isGenerating,
  ]);

  if (!hasContent) return null;

  return (
    <div
      className={
        embedded
          ? 'max-h-[42vh] min-h-[6.5rem] shrink-0 overflow-y-auto border-b border-[var(--border)]/60 px-4 py-3 space-y-2.5'
          : 'mx-3 mt-2 mb-2 rounded-xl border border-[var(--border)]/70 bg-[var(--code-bg)]/80 px-3 py-2 space-y-2'
      }
    >
      <div className="sticky top-0 z-[1] -mx-4 -mt-3 mb-1 flex items-center gap-2 border-b border-[var(--border)]/50 bg-[var(--code-bg)]/95 px-4 py-2 backdrop-blur">
        <span
          className={`h-2 w-2 rounded-full ${
            isGenerating ? 'animate-pulse bg-[var(--copper-melt)]' : 'bg-[var(--success)]'
          }`}
          aria-hidden
        />
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--copper-melt)]">
          {isGenerating ? (planMode ? 'Planning your app' : 'Building your app') : 'Activity'}
        </span>
        {isGenerating && (
          <span className="ml-auto text-[11px] tabular-nums text-[var(--code-comment)]">
            {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}
          </span>
        )}
      </div>
      {activityLog.map((line, i) => (
        <p
          key={`${i}-${line.slice(0, 24)}`}
          className={`flex gap-2 text-[12.5px] leading-relaxed whitespace-pre-wrap break-words ${
            line.includes('❌')
              ? 'max-h-28 overflow-y-auto text-[var(--error)]'
              : line.startsWith('Auto picked')
                ? 'text-[var(--copper-melt)]'
                : 'text-[var(--foreground)]/75'
          }`}
        >
          <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[var(--copper-primary)]/70" aria-hidden />
          <span className="min-w-0">{line}</span>
        </p>
      ))}
      {streamingSteps.length > 0 && (
        <ol className="space-y-1.5" aria-live="polite" aria-label="Build progress">
          {streamingSteps.map((step, i) => {
            const isActive = isGenerating && i === streamingSteps.length - 1;
            const isDone = !isGenerating || i < streamingSteps.length - 1;
            return (
              <li
                key={`${step.source}-${step.id}`}
                className={`flex items-start gap-2 text-[13px] leading-snug ${
                  isActive
                    ? 'text-[var(--copper-melt)]'
                    : isDone
                      ? 'text-[var(--foreground)]/80'
                      : 'text-[var(--code-comment)]'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                    isActive
                      ? 'border-[var(--copper-melt)] text-[var(--copper-melt)]'
                      : isDone
                        ? 'border-[var(--success)] text-[var(--success)]'
                        : 'border-[var(--border)] text-[var(--code-comment)]'
                  }`}
                  aria-hidden
                >
                  {isDone && !isActive ? '✓' : i + 1}
                </span>
                <span className="min-w-0">
                  {step.label}
                  {isActive && (
                    <span
                      className="inline-block w-2 h-[1em] bg-[var(--copper-melt)] animate-pulse align-middle ml-1"
                      aria-hidden
                    />
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {streamingSteps.length === 0 && streamingNarration && (
        <div className="text-[13px] text-[var(--foreground)] leading-relaxed whitespace-pre-wrap">
          {streamingNarration}
          {isGenerating && (
            <span
              className="inline-block w-2 h-[1em] bg-[var(--copper-melt)] animate-pulse align-middle ml-0.5"
              aria-hidden
            />
          )}
        </div>
      )}
      {showCodeStream && streamingCode && (
        <pre className="font-mono text-xs text-[var(--code-tag)] whitespace-pre-wrap break-all leading-relaxed max-h-40 overflow-y-auto rounded-lg bg-black/25 p-2">
          {streamingCode.slice(-1200)}
          <span
            className="inline-block w-2 h-[1.1em] bg-[var(--copper-melt)] animate-pulse align-middle ml-0.5"
            aria-hidden
          />
        </pre>
      )}
      {streamingSteps.length === 0 &&
        !streamingNarration &&
        !streamingCode &&
        (streamingLine || isGenerating) && (
          <p className="text-[13px] text-[var(--copper-melt)] leading-relaxed flex items-start gap-1">
            <span>{streamingLine || (planMode ? 'Planning…' : 'Building…')}</span>
            <span
              className="inline-block w-2.5 h-[1.1em] bg-[var(--copper-melt)] animate-pulse shrink-0"
              aria-hidden
            />
          </p>
        )}
      <div ref={bottomRef} />
    </div>
  );
}
