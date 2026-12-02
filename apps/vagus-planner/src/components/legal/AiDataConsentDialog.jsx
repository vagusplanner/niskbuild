import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { registerAiConsentHost } from '@/lib/ai-data-consent';

/**
 * Global host: shown the first time an AI feature is used (and again after the
 * user withdraws consent). Mounted once inside the Router in App.jsx.
 */
export default function AiDataConsentDialog() {
  const [open, setOpen] = useState(false);
  const resolver = useRef(null);

  const prompt = useCallback(
    () =>
      new Promise((resolve) => {
        resolver.current = resolve;
        setOpen(true);
      }),
    []
  );

  useEffect(() => registerAiConsentHost(prompt), [prompt]);

  const finish = (allowed) => {
    setOpen(false);
    const r = resolver.current;
    resolver.current = null;
    if (r) r(allowed);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && finish(false)}>
      <DialogContent className="sm:max-w-md" data-testid="ai-data-consent">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-5 h-5" /> Share data with our AI provider?
          </DialogTitle>
          <DialogDescription>
            Vagus Planner&apos;s AI features need your permission before they send any of your data.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm leading-relaxed">
          <div>
            <p className="font-semibold">What is sent</p>
            <p>
              The text you type or dictate into an AI feature, plus the details needed to answer that
              request, such as the task, goal, event, journal or trip you ask the AI about. Voice
              recordings are sent for transcription. Religious or health-related content is only
              sent if you separately consent to it.
            </p>
          </div>
          <div>
            <p className="font-semibold">Who receives it</p>
            <p>
              Groq (our AI provider). For general requests that are not religious or health related,
              our backup providers Together AI and Anthropic may be used if Groq is unavailable.
              Each only receives what is needed to answer your request.
            </p>
          </div>
          <div>
            <p className="font-semibold">Your choice</p>
            <p>
              If you choose Don&apos;t allow, nothing is sent and AI features will not run; the rest
              of the app works as normal. You can withdraw permission at any time in Account, Privacy
              &amp; Data. See our{' '}
              <Link to="/privacy" className="underline" onClick={() => finish(false)}>
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" className="min-h-[48px]" onClick={() => finish(false)}>
            Don&apos;t allow
          </Button>
          <Button className="min-h-[48px]" onClick={() => finish(true)}>
            Allow
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
