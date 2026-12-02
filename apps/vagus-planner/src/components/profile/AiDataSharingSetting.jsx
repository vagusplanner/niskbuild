import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  AI_CONSENT_CHANGED_EVENT,
  readAiConsent,
  setAiConsent,
  withdrawAiConsent,
} from '@/lib/ai-data-consent';

/** Account → Privacy & Data: see and withdraw permission to share data with the AI provider. */
export default function AiDataSharingSetting({ userId }) {
  const [status, setStatus] = useState(() => readAiConsent(userId));

  useEffect(() => {
    setStatus(readAiConsent(userId));
    const onChange = () => setStatus(readAiConsent(userId));
    window.addEventListener(AI_CONSENT_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(AI_CONSENT_CHANGED_EVENT, onChange);
  }, [userId]);

  if (!userId) return null;
  const granted = status === 'granted';

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="w-5 h-5" /> AI data sharing
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p>
          {granted
            ? 'You allowed AI features to send your requests to our AI provider (Groq, with backup providers for general requests).'
            : 'AI features are off until you allow them. You will be asked the first time you use one.'}
        </p>
        {granted && (
          <Button
            variant="outline"
            className="w-full min-h-[48px]"
            onClick={() => {
              withdrawAiConsent(userId);
              setStatus(null);
            }}
          >
            Withdraw permission
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
