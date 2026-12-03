/**
 * Consent to share personal data with a third-party AI service.
 * App Store Review Guidelines 5.1.1(i) / 5.1.2(i): disclose what is sent, who
 * receives it, and obtain permission BEFORE any data is sent.
 *
 * Stored on the account (UserSettings.preferences.gdpr_consents.ai_data_sharing_accepted,
 * no DB migration needed) with a per-device localStorage copy. Withdrawing clears both.
 * Fails closed: if the
 * consent dialog is not mounted, or the user declines, no AI request is sent.
 */

const KEY_PREFIX = 'vp_ai_data_consent_v1_';

export const AI_CONSENT_CHANGED_EVENT = 'vp:ai-consent-changed';

export const AI_CONSENT_DECLINED_MESSAGE =
  'AI features need your permission to share data with our AI provider.';

/** Registered (non-LLM-endpoint) functions that send user content to an AI provider. */
export const AI_CONSENT_REQUIRED_FUNCTIONS = new Set([
  'aiSchedulePlanner',
  'aiSchedulingSuggestions',
  'advancedMeetingScheduler',
  'findOptimalMeetingTimes',
  'suggestOptimalMeetingTime',
  'suggestMeetingTimes',
  'suggestPrayerAwareMeetingTimes',
  'aiMeetingAssistant',
  'transcribeAudio',
  'aiEventSummary',
  'parseVoiceCommand',
  'parseNaturalLanguageEvent',
  'suggestOptimalEventTimes',
  'suggestTaskTimeSlots',
  'suggestTaskPriority',
  'translateContent',
  'analyzeChatForActions',
  'generateRecurringTaskDescription',
  'generateTasksFromGoal',
  'generateSmartReminders',
  'analyzeTaskDependencies',
  'planTripWithAi',
  'smartTripPlanner',
  'generatePersonalizedTripSuggestions',
  'generateSmartPackingList',
  'generatePackingList',
  'hadithSRSChallenge',
  'detectConflicts',
]);

export class AiConsentDeclinedError extends Error {
  constructor() {
    super(`VP_AI_CONSENT_DECLINED: ${AI_CONSENT_DECLINED_MESSAGE}`);
    this.name = 'AiConsentDeclinedError';
    this.code = 'VP_AI_CONSENT_DECLINED';
  }
}

export function aiFunctionNeedsConsent(name) {
  return AI_CONSENT_REQUIRED_FUNCTIONS.has(name);
}

/** @returns {'granted' | 'declined' | null} */
export function readAiConsent(userId) {
  if (!userId) return null;
  try {
    const v = localStorage.getItem(KEY_PREFIX + userId);
    return v === 'granted' || v === 'declined' ? v : null;
  } catch {
    return null;
  }
}

export function setAiConsent(userId, value) {
  if (!userId) return;
  try {
    if (value === 'granted' || value === 'declined') {
      localStorage.setItem(KEY_PREFIX + userId, value);
    } else {
      localStorage.removeItem(KEY_PREFIX + userId);
    }
  } catch {
    // ignore storage errors (private mode) — consent is then asked every time
  }
  try {
    window.dispatchEvent(new CustomEvent(AI_CONSENT_CHANGED_EVENT, { detail: { userId, value } }));
  } catch {
    // ignore
  }
}

/** Best-effort: record the choice on the account (UserSettings.preferences.gdpr_consents). */
async function saveAiConsentToAccount(accepted) {
  try {
    const { saveGdprConsents } = await import('./gdpr-consent');
    await saveGdprConsents({
      ai_data_sharing_accepted: accepted,
      ai_data_sharing_updated_at: new Date().toISOString(),
    });
  } catch {
    // The device copy still applies; the account copy is retried on the next change.
  }
}

/** True when the signed-in account has already granted AI data sharing (any device). */
async function readAiConsentFromAccount() {
  try {
    const { base44 } = await import('@/api/base44Client');
    const { parseConsentsFromSettings } = await import('./gdpr-consent');
    const me = await base44.auth.me();
    if (!me?.id) return false;
    const rows = await base44.entities.UserSettings.filter({ user_id: me.id });
    return parseConsentsFromSettings(rows?.[0]).ai_data_sharing_accepted === true;
  } catch {
    return false;
  }
}

export function withdrawAiConsent(userId) {
  setAiConsent(userId, null);
  void saveAiConsentToAccount(false);
}

let hostPrompt = null;
let inFlight = null;

/** The dialog host registers itself here; returns an unregister function. */
export function registerAiConsentHost(promptFn) {
  hostPrompt = promptFn;
  return () => {
    if (hostPrompt === promptFn) hostPrompt = null;
  };
}

/**
 * Resolves when the user has allowed AI data sharing; rejects with
 * AiConsentDeclinedError when they decline (or no dialog is available).
 */
export async function ensureAiDataConsent(userId) {
  if (!userId) return; // not signed in: the server will reject the request anyway
  if (readAiConsent(userId) === 'granted') return;
  // New device or reinstall: honour a permission already given on this account.
  if (await readAiConsentFromAccount()) {
    setAiConsent(userId, 'granted');
    return;
  }
  if (!hostPrompt) throw new AiConsentDeclinedError();
  if (!inFlight) {
    inFlight = hostPrompt()
      .catch(() => false)
      .finally(() => {
        inFlight = null;
      });
  }
  const allowed = await inFlight;
  if (allowed) {
    setAiConsent(userId, 'granted');
    void saveAiConsentToAccount(true);
    return;
  }
  setAiConsent(userId, 'declined');
  throw new AiConsentDeclinedError();
}
