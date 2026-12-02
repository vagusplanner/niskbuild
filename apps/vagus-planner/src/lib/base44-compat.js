import { getVpApiBaseUrl } from '@/lib/vp-env';
// =============================================
// Base44 Compatibility Layer for Vagus Planner
// Maps Base44 SDK calls to Supabase
// =============================================

import { createClient } from '@supabase/supabase-js'
import { redirectToVpLogin, redirectToVpSignup } from './static-bundle'
import { mapSupabaseUserToVpUser } from './vp-auth-user'
import { isUnavailableAiFunction } from './vp-registered-functions'
import { aiFunctionNeedsConsent, ensureAiDataConsent } from './ai-data-consent'
import { buildWhatsAppConnectURL } from './whatsapp'
import { localDateString, toDateOnlyString as toLocalDateOnlyString } from './local-date'
import { notifyVpEntityChange } from './vp-query-keys'

function normalizeSupabaseProjectUrl(raw) {
  if (!raw || typeof raw !== 'string') return ''
  return raw
    .trim()
    .replace(/\/$/, '')
    .replace(/\/rest\/v1$/i, '')
    .replace(/\/$/, '')
}

const supabaseUrl = normalizeSupabaseProjectUrl(import.meta.env.VITE_SUPABASE_URL)
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('⚠️ Missing Supabase environment variables')
}

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '')

let lastVpApiSessionTimedOut = false

/** True if the latest getVpApiFetchHeaders({ sessionTimeoutMs }) call hit getSession soft-timeout. */
export function consumeVpApiSessionTimedOut() {
  const hit = lastVpApiSessionTimedOut
  lastVpApiSessionTimedOut = false
  return hit
}

/**
 * Bearer token for cross-origin VP API calls (e.g. Capacitor). Web preview still uses cookies.
 * Default (no options): identical to 83a07d7 — await getSession() with no timeout.
 * Optional `{ sessionTimeoutMs }` (billing-status only): race getSession; on timeout return
 * headers without Authorization and set consumeVpApiSessionTimedOut().
 *
 * @param {{ sessionTimeoutMs?: number }} [options]
 */
export async function getVpApiFetchHeaders(options) {
  const headers = { 'Content-Type': 'application/json' }
  lastVpApiSessionTimedOut = false
  const sessionTimeoutMs =
    options &&
    typeof options.sessionTimeoutMs === 'number' &&
    options.sessionTimeoutMs > 0
      ? options.sessionTimeoutMs
      : null
  try {
    if (sessionTimeoutMs == null) {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      const token = session?.access_token
      if (token) {
        headers.Authorization = `Bearer ${token}`
      }
    } else {
      const sessionResult = await Promise.race([
        supabase.auth.getSession().then((result) => ({ timedOut: false, result })),
        new Promise((resolve) => {
          setTimeout(() => resolve({ timedOut: true }), sessionTimeoutMs)
        }),
      ])
      if (sessionResult?.timedOut) {
        lastVpApiSessionTimedOut = true
        return headers
      }
      const session = sessionResult?.result?.data?.session
      const token = session?.access_token
      if (token) {
        headers.Authorization = `Bearer ${token}`
      }
    }
  } catch {
    // Cookie session may still authenticate same-origin web requests.
  }
  return headers
}

const FIRSTPARTY_SCHEMA = 'firstparty'

/** True for a real id we can send to PostgREST UUID columns / .eq('id', …). */
function isUsableId(value) {
  if (value == null) return false
  const s = String(value).trim()
  // postgrest-js stringifies bare `undefined`/`null` into the filter URL as those words
  if (!s || s === 'undefined' || s === 'null') return false
  return true
}

function requireUsableId(entityName, id, action) {
  if (isUsableId(id)) return String(id).trim()
  throw new Error(
    `${entityName} ${action} requires a valid id (got ${id === undefined ? 'undefined' : JSON.stringify(id)})`
  )
}

// Entity mapping: Base44 entity names → Supabase table names (firstparty schema)
const ENTITY_TABLES = {
  Task: 'vp_tasks',
  UserSettings: 'vp_user_settings',
  Category: 'vp_categories',
  Event: 'vp_events',
  Holiday: 'vp_holidays',
  Reflection: 'vp_reflections',
  Expense: 'vp_expenses',
  Goal: 'vp_goals',
  LifeGoal: 'vp_goals',
  PrayerLog: 'vp_prayer_logs',
  Period: 'vp_periods',
  IslamicEvent: 'vp_islamic_events',
  ConflictResolution: 'vp_conflict_resolutions',
  Habit: 'vp_habits',
  HabitCompletion: 'vp_habit_completions',
  SharedCalendar: 'vp_shared_calendars',
  GroupCalendar: 'vp_group_calendars',
  Team: 'vp_teams',
  TeamMember: 'vp_team_members',
  GroupMessage: 'vp_group_messages',
  GroupChat: 'vp_group_chats',
  Meeting: 'vp_meetings',
  Subscription: 'vp_subscriptions',
  Invoice: 'vp_invoices',
  Usage: 'vp_usage',
  NotificationPreference: 'vp_notification_preferences',
  Notification: 'vp_notifications',
  Chat: 'vp_chats',
  LiveLocation: 'vp_live_locations',
  Hadith: 'vp_saved_hadiths',
  EventEdit: 'vp_event_edits',
  EventComment: 'vp_comments',
  Comment: 'vp_comments',
  SharedFile: 'vp_shared_files',
  EventLock: 'vp_event_locks',
  SyncState: 'vp_sync_states',
  TaskShare: 'vp_task_shares',
  Reminder: 'vp_reminders',
}

function tableFrom(tableName) {
  return supabase.schema(FIRSTPARTY_SCHEMA).from(tableName)
}

/**
 * Personal entities that callers treat as "mine" (almost always via list()[0]).
 * Platform-owner RLS can return every row on these tables; without an explicit
 * user_id filter the UI can read/update another user's row (e.g. Art.9 consent
 * appearing active in Privacy while the LLM gate reads the owner's empty row).
 */
const CURRENT_USER_SCOPED_ENTITIES = new Set([
  'UserSettings',
  'Task',
  'Category',
  'Event',
  'Holiday',
  'Reflection',
  'Expense',
  'Goal',
  'LifeGoal',
  'PrayerLog',
  'Period',
  'IslamicEvent',
  'ConflictResolution',
  'Habit',
  'HabitCompletion',
  'Meeting',
  'Subscription',
  'Invoice',
  'Usage',
  'NotificationPreference',
  'Chat',
  'Hadith',
  'EventEdit',
  'EventLock',
  'SyncState',
  'Reminder',
])

/**
 * Apply user_id scope to a PostgREST builder.
 *
 * MUST stay synchronous and must never be `async` while returning a builder:
 * PostgREST builders are thenables, and `return query.eq(...)` from an async
 * function causes JS to await/execute the request early — yielding `{ data, error }`
 * instead of a chainable builder, so the next `.order()` throws
 * "t.order is not a function".
 */
function scopeQueryToCurrentUser(query, entityName, criteria = {}, userId = null) {
  if (!CURRENT_USER_SCOPED_ENTITIES.has(entityName)) return query
  // Honor an explicit caller filter (admin/debug tools may pass user_id).
  if (criteria?.user_id != null || criteria?.userId != null) return query
  if (!userId) return query
  return query.eq('user_id', userId)
}

// Base44 field names → Supabase column names
const COLUMN_ALIASES = {
  updated_date: 'updated_at',
  created_date: 'created_at',
  completion_date: 'completed_at',
  start_date: 'due_date',
}

const ENTITY_COLUMN_ALIASES = {
  Event: { start_date: 'event_date', created_by: '__skip__' },
  Task: { description: 'description' },
  // Production vp_holidays uses `date` (not holiday_date). Repo migrations assumed holiday_date.
  Holiday: {
    start_date: 'date',
    holiday_date: 'date',
    title: 'name',
    created_by: '__skip__',
    notes: '__skip__',
    recurring_yearly: '__skip__',
  },
  // Production vp_periods is a Base44-era stub: due_date exists, start_date/end_date/cycle_length do not.
  // Global COLUMN_ALIASES also maps start_date→due_date; keep this explicit so sorts never 400.
  Period: {
    start_date: 'due_date',
    end_date: '__skip__',
    cycle_length: '__skip__',
    period_length: '__skip__',
    flow: '__skip__',
    symptoms: '__skip__',
    notes: '__skip__',
  },
  Expense: { created_by: '__skip__' },
  PrayerLog: { date: 'prayed_at' },
  Goal: { due_date: 'target_date' },
  IslamicEvent: { date: 'gregorian_date' },
  NotificationPreference: { user_email: '__skip__' },
}

const NOTIFICATION_PREFERENCE_METADATA_KEYS = new Set([
  'billing_emails',
  'renewal_reminders',
  'payment_alerts',
  'upgrade_confirmations',
])

/** Production vp_tasks.priority is text ("low"|"medium"|"high"|"urgent"). */
const TASK_PRIORITY_LABELS = new Set(['low', 'medium', 'high', 'urgent'])
const TASK_PRIORITY_FROM_NUMBER = { 0: 'low', 1: 'low', 2: 'medium', 3: 'high' }
const TASK_STATUS_MAP = {
  todo: 'pending',
  pending: 'pending',
  in_progress: 'in_progress',
  completed: 'completed',
  done: 'completed',
  cancelled: 'cancelled',
  not_started: 'pending',
  blocked: 'pending',
}

function mapTaskPriority(value) {
  if (typeof value === 'string') {
    const lower = value.toLowerCase().trim()
    if (TASK_PRIORITY_LABELS.has(lower)) return lower
    // Legacy numeric strings
    const asNum = Number(lower)
    if (!Number.isNaN(asNum) && TASK_PRIORITY_FROM_NUMBER[asNum] != null) {
      return TASK_PRIORITY_FROM_NUMBER[asNum]
    }
    return 'medium'
  }
  if (typeof value === 'number' && !Number.isNaN(value)) {
    return TASK_PRIORITY_FROM_NUMBER[Math.min(3, Math.max(0, value))] ?? 'medium'
  }
  return 'medium'
}

function mapTaskStatus(value) {
  if (typeof value === 'string') return TASK_STATUS_MAP[value.toLowerCase()] ?? 'pending'
  return 'pending'
}

function asJsonArray(value) {
  if (Array.isArray(value)) return value
  return null
}

async function getCurrentUserId() {
  const { data: { user } } = await supabase.auth.getUser()
  return user?.id ?? null
}

/** Base44 field names → Supabase columns for insert/update */
function mapPayloadToRow(entityName, payload, userId) {
  const p = payload ?? {}

  if (entityName === 'Event') {
    const row = {}
    if (userId) row.user_id = userId
    if (p.title != null) row.title = p.title
    if (p.description != null) row.description = p.description
    if (p.location != null) row.location = p.location
    const start = p.start_date ?? p.event_date
    if (start != null) row.event_date = start
    if (p.end_date != null) row.end_date = p.end_date
    if (p.source != null) row.source = p.source
    if (p.external_id != null) row.external_id = p.external_id
    if (p.external_calendar_type != null) row.external_calendar_type = p.external_calendar_type
    if (p.is_all_day != null) row.is_all_day = Boolean(p.is_all_day)
    if (p.metadata != null && typeof p.metadata === 'object') row.metadata = p.metadata
    return row
  }

  if (entityName === 'Task') {
    const row = {}
    if (userId) row.user_id = userId
    if (p.title != null && String(p.title).trim()) row.title = String(p.title).trim()
    else if (userId) row.title = 'Untitled'
    // Production has `description` (not legacy `notes`-only). Persist both when present.
    if (p.description != null) {
      const desc = String(p.description).trim()
      if (desc) row.description = desc
    }
    if (p.notes != null) {
      const notes = String(p.notes).trim()
      if (notes) row.notes = notes
    }
    if (p.due_date != null && p.due_date !== '') {
      const raw = String(p.due_date).trim()
      // Date-only strings must not use `new Date('yyyy-MM-dd')` (UTC midnight → day shift).
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        row.due_date = `${raw}T12:00:00.000Z`
      } else {
        const due = new Date(raw)
        if (!Number.isNaN(due.getTime())) row.due_date = due.toISOString()
      }
    }
    if (p.due_time != null && String(p.due_time).trim()) {
      row.due_time = String(p.due_time).trim()
    }
    if (p.priority != null) row.priority = mapTaskPriority(p.priority)
    if (p.status != null) row.status = mapTaskStatus(p.status)
    else if (userId && row.title) row.status = 'pending'
    if (p.category != null && String(p.category).trim()) {
      row.category = String(p.category).trim().toLowerCase()
    }
    if (p.estimated_minutes != null && p.estimated_minutes !== '') {
      const mins = Number(p.estimated_minutes)
      if (Number.isFinite(mins) && mins > 0) row.estimated_minutes = Math.round(mins)
    }
    // NOT NULL jsonb columns: always set defaults on create so multi-row
    // bulkCreate inserts don't send null for omitted keys (PostgREST coalesces
    // batch keys and skips DB defaults).
    const subtasks = asJsonArray(p.subtasks)
    if (subtasks) row.subtasks = subtasks
    else if (userId) row.subtasks = []
    const tags = asJsonArray(p.tags)
    if (tags) row.tags = tags
    else if (userId) row.tags = []
    const dependencies = asJsonArray(p.dependencies)
    if (dependencies) row.dependencies = dependencies
    else if (userId) row.dependencies = []
    if (isUsableId(p.event_id)) row.event_id = String(p.event_id).trim()
    if (isUsableId(p.assigned_to)) row.assigned_to = String(p.assigned_to).trim()
    if (isUsableId(p.assigned_by)) row.assigned_by = String(p.assigned_by).trim()
    return row
  }

  if (entityName === 'Reminder') {
    const row = {}
    if (userId) row.user_id = userId
    if (p.title != null && String(p.title).trim()) row.title = String(p.title).trim()
    else if (userId) row.title = 'Reminder'
    const body = p.body ?? p.description
    if (body != null && String(body).trim()) row.body = String(body).trim()
    else if (userId) row.body = row.title
    const reminderType = p.reminder_type ?? p.reminderType ?? 'event'
    const allowed = new Set(['general', 'prayer', 'task_due', 'event', 'journal'])
    row.reminder_type = allowed.has(String(reminderType)) ? String(reminderType) : 'event'
    const scheduled = p.scheduled_at ?? p.scheduledAt
    if (scheduled != null && scheduled !== '') {
      const d = new Date(scheduled)
      if (!Number.isNaN(d.getTime())) row.scheduled_at = d.toISOString()
    }
    if (p.channel != null) row.channel = p.channel
    if (p.metadata != null && typeof p.metadata === 'object') row.metadata = p.metadata
    return row
  }

  if (entityName === 'Expense') {
    const row = { amount: p.amount ?? 0 }
    if (userId) row.user_id = userId
    if (p.category != null) row.category = p.category
    const desc = p.description ?? p.notes ?? p.title
    if (desc != null) row.description = desc
    if (p.date != null) {
      const raw = String(p.date).trim()
      // Date-only → noon UTC so the calendar day is stable across timezones.
      row.date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00.000Z` : p.date
    }
    const typeRaw = p.type != null ? String(p.type).trim().toLowerCase() : ''
    const allowedTypes = new Set(['expense', 'income', 'saving', 'zakat', 'sadaqa'])
    row.type = allowedTypes.has(typeRaw) ? typeRaw : 'expense'
    return row
  }

  if (entityName === 'Holiday') {
    // Production firstparty.vp_holidays (confirmed via PostgREST):
    //   id, user_id, name, date, created_at, status, destination, end_date,
    //   budget, accommodation, flight_details
    // NOT present: holiday_date, notes, recurring_yearly, updated_at, title, start_date
    // (Repo migrations assumed holiday_date/notes — CREATE TABLE IF NOT EXISTS was a no-op
    // against the older Base44-era stub that used `date` instead.)
    const destination = p.destination != null ? String(p.destination).trim() : ''
    const endRaw = p.end_date
    const end_date =
      endRaw != null && String(endRaw).trim() !== ''
        ? String(endRaw).split('T')[0]
        : null
    const status =
      p.status != null && String(p.status).trim() !== ''
        ? String(p.status).trim()
        : 'planned'
    const accommodation = p.accommodation != null ? String(p.accommodation) : ''
    let flight_details = p.flight_details != null ? String(p.flight_details) : ''
    let budget = null
    if (p.budget != null && p.budget !== '') {
      const n = Number(p.budget)
      if (Number.isFinite(n)) budget = n
    }
    const userNotes =
      p.notes != null
        ? typeof p.notes === 'string'
          ? p.notes
          : JSON.stringify(p.notes)
        : p.description != null
          ? String(p.description)
          : ''
    // No `notes` column in production — fold free-text notes into flight_details.
    if (userNotes.trim()) {
      flight_details = flight_details
        ? `${flight_details}\n\nNotes: ${userNotes.trim()}`
        : userNotes.trim()
    }

    const row = { name: p.name ?? p.title ?? 'Holiday' }
    if (userId) row.user_id = userId
    const start = p.date ?? p.holiday_date ?? p.start_date
    if (start != null && String(start).trim() !== '') {
      row.date = String(start).split('T')[0]
    } else if (userId) {
      row.date = localDateString()
    }
    if (userId) row.status = status
    if (destination) row.destination = destination
    if (end_date) row.end_date = end_date
    if (budget != null) row.budget = budget
    if (accommodation) row.accommodation = accommodation
    if (flight_details) row.flight_details = flight_details
    return row
  }

  if (entityName === 'IslamicEvent') {
    const row = {
      title: p.title ?? 'Milestone',
      category: p.category ?? 'personal',
      event_type: p.event_type ?? p.milestone_type ?? 'custom',
    }
    if (userId) row.user_id = userId
    const gregorian = p.gregorian_date ?? p.date ?? p.start_date
    if (gregorian != null && String(gregorian).trim() !== '') {
      row.gregorian_date = String(gregorian).split('T')[0]
    }
    if (p.description != null) row.description = p.description
    if (p.hijri_month != null) row.hijri_month = p.hijri_month
    if (p.hijri_day != null) row.hijri_day = p.hijri_day
    if (p.hijri_year != null) row.hijri_year = String(p.hijri_year)
    if (p.is_recurring != null) row.is_recurring = p.is_recurring
    if (p.recurrence_type != null) row.recurrence_type = p.recurrence_type
    if (p.color != null) row.color = p.color
    if (p.reminder_enabled != null) row.reminder_enabled = p.reminder_enabled
    if (p.milestone_type != null || p.notes != null) {
      const meta = {
        timeline: true,
        milestone_type: p.milestone_type ?? undefined,
      }
      try {
        if (typeof p.notes === 'string' && p.notes.trim().startsWith('{')) {
          Object.assign(meta, JSON.parse(p.notes))
        }
      } catch {
        /* keep meta */
      }
      const descParts = [p.description, `<!--timeline:${JSON.stringify(meta)}-->`].filter(Boolean)
      row.description = descParts.join('\n')
    }
    row.updated_at = new Date().toISOString()
    return row
  }

  if (entityName === 'Reflection') {
    const row = {
      content: p.content ?? p.description ?? p.title ?? '',
    }
    if (userId) row.user_id = userId
    // Prefer date-only → timestamptz midnight; accept full ISO too.
    const rawDate = p.date ?? p.entry_date
    if (rawDate != null && String(rawDate).trim() !== '') {
      const s = String(rawDate).trim()
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        row.date = `${s}T12:00:00.000Z`
      } else {
        const d = new Date(s)
        if (!Number.isNaN(d.getTime())) row.date = d.toISOString()
      }
    }
    // Schema is content+date only — pack UI fields into a JSON envelope in content.
    const meta = {}
    for (const key of [
      'title',
      'mood',
      'mood_rating',
      'tags',
      'category',
      'gratitude_items',
      'wins',
      'challenges',
      'lessons_learned',
      'tomorrow_focus',
      'is_private',
      'word_count',
    ]) {
      if (p[key] != null) meta[key] = p[key]
    }
    if (Object.keys(meta).length > 0) {
      const body = typeof row.content === 'string' ? row.content : ''
      row.content = JSON.stringify({ __vp_journal: 1, meta, body })
    }
    return row
  }

  if (entityName === 'PrayerLog') {
    // Production firstparty.vp_prayer_logs columns:
    //   id, user_id, prayer_name, prayed_at, status, created_at
    // UI historically sent date/prayer_type/location/notes/etc. — strip unknowns.
    const row = {}
    if (userId) row.user_id = userId
    const name = p.prayer_name ?? p.prayer ?? p.name
    if (name != null && String(name).trim()) {
      row.prayer_name = String(name).trim()
    }

    if (p.status != null && String(p.status).trim()) {
      row.status = String(p.status).trim()
    }

    // Build prayed_at from date + optional time, or explicit prayed_at / performed_at.
    // Prefer a real clock time over placeholders like "--:--"
    const dayRaw = p.date ?? null
    const candidateTimes = [p.performed_at, p.prayer_time, p.due_time]
    let timeRaw = null
    for (const candidate of candidateTimes) {
      if (typeof candidate === 'string' && /^\d{1,2}:\d{2}/.test(candidate.trim())) {
        timeRaw = candidate.trim()
        break
      }
    }
    let prayedAt = null
    if (p.prayed_at != null && String(p.prayed_at).trim() !== '') {
      const s = String(p.prayed_at).trim()
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        const hhmm = timeRaw
          ? String(timeRaw).replace(/\s*\(.*?\)/, '').trim().slice(0, 5)
          : '12:00'
        prayedAt = new Date(`${s}T${hhmm}:00`)
      } else {
        prayedAt = new Date(s)
      }
    } else if (dayRaw != null && String(dayRaw).trim() !== '') {
      const day = String(dayRaw).trim().split('T')[0]
      if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
        const time = timeRaw
          ? String(timeRaw).replace(/\s*\(.*?\)/, '').trim()
          : '12:00'
        const hhmm = /^\d{1,2}:\d{2}/.test(time) ? time.slice(0, 5) : '12:00'
        prayedAt = new Date(`${day}T${hhmm}:00`)
      }
    }
    if (prayedAt && !Number.isNaN(prayedAt.getTime())) {
      row.prayed_at = prayedAt.toISOString()
    }
    return row
  }

  if (entityName === 'Goal' || entityName === 'LifeGoal') {
    const statusMap = {
      not_started: 'active',
      in_progress: 'active',
      on_hold: 'active',
      active: 'active',
      completed: 'completed',
      archived: 'archived',
    }
    const row = { title: p.title ?? 'Goal' }
    if (userId) row.user_id = userId
    if (p.description != null) row.description = p.description
    // Empty string is invalid for timestamptz — omit rather than send "".
    const rawTarget = p.target_date ?? p.due_date ?? p.deadline
    if (rawTarget != null && String(rawTarget).trim() !== '') {
      row.target_date = rawTarget
    }
    if (p.status != null) row.status = statusMap[p.status] ?? 'active'
    const progress = p.progress ?? p.progress_percentage
    if (progress != null && progress !== '') {
      const n = Number(progress)
      if (Number.isFinite(n)) row.progress = Math.min(100, Math.max(0, n))
    }
    if (p.priority != null && p.priority !== '') row.priority = p.priority
    if (p.category != null && p.category !== '') row.category = p.category
    if (p.motivation != null) row.motivation = p.motivation
    if (p.obstacles != null) row.obstacles = p.obstacles
    if (p.notes != null) row.notes = p.notes
    if (Array.isArray(p.tags)) row.tags = p.tags
    if (Array.isArray(p.resources_needed)) row.resources_needed = p.resources_needed
    // LifeGoalDetails uses action_tasks; GoalFormModal uses action_steps — same jsonb column.
    if (Array.isArray(p.action_steps)) row.action_steps = p.action_steps
    else if (Array.isArray(p.action_tasks)) row.action_steps = p.action_tasks
    if (Array.isArray(p.milestones)) row.milestones = p.milestones
    row.updated_at = new Date().toISOString()
    return row
  }

  if (entityName === 'Habit') {
    const row = {}
    if (userId) row.user_id = userId
    // Schema column is `name`; many UI call sites still send `title`.
    const name = p.name ?? p.title
    if (name != null && String(name).trim()) row.name = String(name).trim()
    else if (userId) row.name = 'Habit'
    const desc = p.description ?? p.notes
    if (desc != null) {
      row.description = typeof desc === 'string' ? desc : JSON.stringify(desc)
    } else if (p.target_count != null) {
      row.description = JSON.stringify({
        target_count: p.target_count,
        unit: p.unit ?? 'times',
      })
    }
    if (p.frequency != null) row.frequency = p.frequency
    if (p.category != null && p.category !== '') row.category = p.category
    if (p.color != null) row.color = p.color
    if (p.is_active != null) row.is_active = p.is_active !== false
    else if (userId) row.is_active = true
    if (Array.isArray(p.target_days)) row.target_days = p.target_days
    if (p.target_day_of_month != null) row.target_day_of_month = p.target_day_of_month
    if (Array.isArray(p.completion_dates)) row.completion_dates = p.completion_dates
    else if (userId) row.completion_dates = []
    if (p.streak != null) row.streak = p.streak
    if (p.best_streak != null) row.best_streak = p.best_streak
    if (p.auto_schedule != null) row.auto_schedule = !!p.auto_schedule
    if (p.reminder_enabled != null) row.reminder_enabled = !!p.reminder_enabled
    row.updated_at = new Date().toISOString()
    return row
  }

  if (entityName === 'NotificationPreference') {
    return mapNotificationPreferencePayloadToRow(p, null, userId)
  }

  if (entityName === 'Hadith') {
    const english =
      p.english_translation ?? p.translation ?? p.english ?? p.text ?? ''
    const row = {
      english_translation: typeof english === 'string' ? english : String(english ?? ''),
    }
    if (userId) row.user_id = userId
    const arabic = p.arabic_text ?? p.arabic
    if (arabic != null) row.arabic_text = arabic
    if (p.narrator != null) row.narrator = p.narrator
    if (p.source != null) row.source = p.source
    if (p.reference != null) row.reference = p.reference
    if (p.collection != null) row.collection = p.collection
    else if (p.source != null && !p.collection) row.collection = p.source
    if (p.category != null) row.category = p.category
    if (p.grade != null) row.grade = p.grade
    if (p.title != null) row.title = p.title
    if (p.notes != null) row.notes = typeof p.notes === 'string' ? p.notes : JSON.stringify(p.notes)
    if (p.hadith_number != null || p.hadithNumber != null) {
      const n = Number(p.hadith_number ?? p.hadithNumber)
      if (Number.isFinite(n)) row.hadith_number = n
    }
    if (p.is_favorite != null) row.is_favorite = p.is_favorite !== false
    else row.is_favorite = true
    if (p.ai_context != null) {
      row.ai_context =
        typeof p.ai_context === 'object' && !Array.isArray(p.ai_context)
          ? p.ai_context
          : { value: p.ai_context }
    }
    row.updated_at = new Date().toISOString()
    return row
  }

  if (entityName === 'EventEdit') {
    const row = {}
    if (userId) row.user_id = userId
    if (isUsableId(p.event_id)) row.event_id = String(p.event_id).trim()
    row.kind = p.kind === 'history' ? 'history' : 'presence'
    if (p.editor_email != null) row.editor_email = p.editor_email
    if (p.editor_name != null) row.editor_name = p.editor_name
    if (p.field != null) row.field = p.field
    if (p.color != null) row.color = p.color
    if (p.cursor_position != null) row.cursor_position = p.cursor_position
    if (p.selection_start != null) row.selection_start = p.selection_start
    if (p.selection_end != null) row.selection_end = p.selection_end
    row.last_active = p.last_active ?? new Date().toISOString()
    if (p.previous_value != null) row.previous_value = String(p.previous_value)
    if (p.new_value != null) row.new_value = String(p.new_value)
    row.updated_at = new Date().toISOString()
    return row
  }

  if (entityName === 'Comment' || entityName === 'EventComment') {
    const entityType =
      p.entity_type ??
      p.context_type ??
      (entityName === 'EventComment' || p.event_id ? 'event' : 'event')
    const entityId = p.entity_id ?? p.context_id ?? p.event_id
    const content = p.content ?? p.message ?? ''
    const row = {
      entity_type: entityType,
      // Never String(undefined) → "undefined" into a uuid column
      entity_id: isUsableId(entityId) ? String(entityId).trim() : null,
      content,
      author_email: p.author_email ?? p.user_email ?? null,
      author_name: p.author_name ?? p.user_name ?? null,
    }
    if (userId) row.user_id = userId
    row.updated_at = new Date().toISOString()
    return row
  }

  if (entityName === 'SharedFile') {
    const row = {
      file_name: p.file_name ?? p.name ?? 'file',
      storage_provider: p.storage_provider ?? 'supabase',
    }
    if (userId) row.user_id = userId
    const eventId = p.event_id ?? p.shared_in_event
    if (isUsableId(eventId)) {
      row.event_id = String(eventId).trim()
    }
    if (isUsableId(p.chat_id)) {
      row.chat_id = String(p.chat_id).trim()
    }
    if (p.file_type != null) row.file_type = p.file_type
    if (p.file_size != null) {
      const n = Number(p.file_size)
      if (Number.isFinite(n)) row.file_size = Math.round(n)
    }
    if (p.storage_path != null && String(p.storage_path).trim() !== '') {
      row.storage_path = String(p.storage_path).trim()
    }
    if (p.file_url != null) row.file_url = p.file_url
    return row
  }

  if (entityName === 'EventLock') {
    const row = {}
    if (userId) row.user_id = userId
    if (isUsableId(p.event_id)) row.event_id = String(p.event_id).trim()
    if (p.locked_by != null) row.locked_by = p.locked_by
    row.last_active = p.last_active ?? new Date().toISOString()
    row.updated_at = new Date().toISOString()
    return row
  }

  if (entityName === 'SyncState') {
    const row = { service: p.service ?? 'googlecalendar' }
    if (userId) row.user_id = userId
    if (p.status != null) row.status = p.status
    if (p.last_synced_at != null) row.last_synced_at = p.last_synced_at
    if (p.last_attempted_at != null) row.last_attempted_at = p.last_attempted_at
    if (p.last_error != null) row.last_error = p.last_error
    if (p.sync_token != null) row.sync_token = p.sync_token
    if (p.metadata != null) row.metadata = p.metadata
    row.updated_at = new Date().toISOString()
    return row
  }

  if (entityName === 'TaskShare') {
    const row = {
      shared_with_email: p.shared_with_email ?? p.shared_with,
      permission: p.permission === 'edit' ? 'edit' : 'view',
      status: p.status ?? 'pending',
    }
    if (userId) row.user_id = userId
    if (isUsableId(p.task_id)) row.task_id = String(p.task_id).trim()
    if (p.shared_by != null || p.shared_by_email != null) {
      row.shared_by_email = p.shared_by_email ?? p.shared_by
    }
    row.updated_at = new Date().toISOString()
    return row
  }

  if (entityName === 'SharedCalendar') {
    const row = {
      owner_email: p.owner_email,
      shared_with_email: (p.shared_with_email ?? '').toLowerCase().trim(),
      permission: ['view', 'edit', 'invite'].includes(p.permission) ? p.permission : 'view',
      notify_on_changes: p.notify_on_changes !== false,
      calendar_type: p.calendar_type === 'group' ? 'group' : 'personal',
    }
    if (userId) row.user_id = userId
    if (isUsableId(p.group_calendar_id)) row.group_calendar_id = String(p.group_calendar_id).trim()
    row.updated_at = new Date().toISOString()
    return row
  }

  if (entityName === 'Notification') {
    const row = {
      recipient_email: (p.recipient_email ?? p.user_email ?? '').toLowerCase().trim(),
      type: p.type ?? 'general',
      title: p.title ?? 'Notification',
      message: p.message ?? null,
      priority: p.priority ?? 'medium',
      is_read: p.is_read === true,
      dismissed: p.dismissed === true,
    }
    if (userId) row.user_id = userId
    if (p.icon != null) row.icon = p.icon
    if (p.entity_type != null) row.entity_type = p.entity_type
    if (isUsableId(p.entity_id)) row.entity_id = String(p.entity_id).trim()
    if (p.scheduled_for != null) row.scheduled_for = p.scheduled_for
    if (p.metadata != null) row.metadata = p.metadata
    else if (p.action_url != null) row.metadata = { action_url: p.action_url }
    row.updated_at = new Date().toISOString()
    return row
  }

  if (entityName === 'Period') {
    return mapPeriodPayloadToRow(p, userId)
  }

  if (entityName === 'HabitCompletion') {
    return mapHabitCompletionPayloadToRow(p, userId)
  }

  const row = { ...p }
  if (userId && row.user_id == null) row.user_id = userId
  return row
}

/**
 * Production vp_periods columns (live probe): id, user_id, due_date, created_at, name.
 * UI uses start_date/end_date/cycle_length/flow/notes — pack extras into `name` JSON
 * (same pattern as Holiday notes) until the periods migration adds real columns.
 */
function mapPeriodPayloadToRow(payload, userId) {
  const p = payload ?? {}
  const start = toDateOnlyString(p.start_date ?? p.due_date) ?? p.start_date ?? p.due_date
  const end = toDateOnlyString(p.end_date) ?? p.end_date ?? null
  const meta = {
    _vp_period: 1,
  }
  if (end != null && String(end).trim() !== '') meta.end_date = end
  if (p.cycle_length != null && p.cycle_length !== '') {
    const n = Number(p.cycle_length)
    if (Number.isFinite(n)) meta.cycle_length = Math.round(n)
  }
  if (p.period_length != null && p.period_length !== '') {
    const n = Number(p.period_length)
    if (Number.isFinite(n)) meta.period_length = Math.round(n)
  }
  if (p.flow != null && String(p.flow).trim() !== '') meta.flow = String(p.flow).trim()
  if (p.notes != null && String(p.notes).trim() !== '') meta.notes = String(p.notes)
  if (p.symptoms != null) meta.symptoms = p.symptoms

  const row = {
    name: JSON.stringify(meta),
  }
  if (userId) row.user_id = userId
  if (start != null && String(start).trim() !== '') {
    row.due_date = start
    // Prefer real start_date when migration is applied; create/update fallback strips it.
    row.start_date = start
  }
  if (end != null && String(end).trim() !== '') row.end_date = end
  if (meta.cycle_length != null) row.cycle_length = meta.cycle_length
  if (meta.period_length != null) row.period_length = meta.period_length
  if (meta.flow != null) row.flow = meta.flow
  if (meta.notes != null) row.notes = meta.notes
  if (meta.symptoms != null) row.symptoms = meta.symptoms
  return row
}

function mapPeriodFromRow(row) {
  if (!row) return row
  let end_date = row.end_date ?? null
  let cycle_length = row.cycle_length ?? null
  let period_length = row.period_length ?? null
  let flow = row.flow ?? null
  let notes = row.notes ?? ''
  let symptoms = row.symptoms ?? null

  if (typeof row.name === 'string' && row.name.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(row.name)
      if (parsed && typeof parsed === 'object' && parsed._vp_period) {
        if (!end_date && parsed.end_date) end_date = parsed.end_date
        if (cycle_length == null && parsed.cycle_length != null) cycle_length = parsed.cycle_length
        if (period_length == null && parsed.period_length != null) period_length = parsed.period_length
        if (!flow && parsed.flow) flow = parsed.flow
        if ((!notes || notes === row.name) && parsed.notes) notes = parsed.notes
        if (symptoms == null && parsed.symptoms != null) symptoms = parsed.symptoms
      }
    } catch {
      /* plain name */
    }
  }

  const start = toDateOnlyString(row.start_date ?? row.due_date) ?? row.start_date ?? row.due_date
  return {
    ...row,
    start_date: start,
    due_date: row.due_date ?? start,
    end_date,
    cycle_length: cycle_length ?? 28,
    period_length,
    flow,
    notes,
    symptoms,
  }
}

/**
 * vp_habit_completions: habit_id, completed_at (timestamptz), notes — no `count`.
 * UI uses completion_date (yyyy-MM-dd) for same-day checks.
 */
function mapHabitCompletionPayloadToRow(payload, userId) {
  const p = payload ?? {}
  const row = {}
  if (userId) row.user_id = userId
  if (isUsableId(p.habit_id)) row.habit_id = String(p.habit_id).trim()
  const day =
    toDateOnlyString(p.completion_date ?? p.completed_at) ??
    toDateOnlyString(p.date) ??
    localDateString()
  // Store noon UTC-ish via local midnight ISO so the date-only prefix is stable on read.
  row.completed_at = `${day}T12:00:00.000Z`
  if (p.notes != null && String(p.notes).trim() !== '') {
    row.notes = String(p.notes)
  }
  // Explicitly omit invalid UI fields (e.g. count) — not on vp_habit_completions.
  return row
}

function mapHabitCompletionFromRow(row) {
  if (!row) return row
  const completion_date =
    toDateOnlyString(row.completed_at ?? row.completion_date) ??
    row.completion_date ??
    null
  return {
    ...row,
    completion_date,
    completed_at: row.completed_at ?? completion_date,
    habit_id: row.habit_id ?? null,
    created_date: row.created_at ?? row.created_date,
  }
}

function mapNotificationPreferencePayloadToRow(payload, existingRow, userId) {
  const p = payload ?? {}
  const metadata = {
    ...(existingRow?.metadata && typeof existingRow.metadata === 'object'
      ? existingRow.metadata
      : {}),
  }
  for (const key of NOTIFICATION_PREFERENCE_METADATA_KEYS) {
    if (key in p) metadata[key] = p[key]
  }

  const row = {}
  if (userId) row.user_id = userId
  if (p.notification_type != null) row.notification_type = p.notification_type
  if (p.enabled != null) row.enabled = p.enabled !== false
  else if (p.billing_emails != null) row.enabled = p.billing_emails !== false
  if (p.priority != null) row.priority = p.priority
  if (p.advance_notice_minutes != null) {
    row.advance_notice_minutes = p.advance_notice_minutes
  }
  if (p.channels != null) row.channels = p.channels
  if (Object.keys(metadata).length > 0) row.metadata = metadata
  row.updated_at = new Date().toISOString()
  return row
}

const USER_SETTINGS_COLUMN_MAP = {
  notifications_enabled: 'push_notifications_enabled',
  email_notifications: 'email_notifications_enabled',
  notify_prayer: 'prayer_reminders_enabled',
  notify_events: 'event_reminders_enabled',
  notify_tasks: 'task_due_reminders_enabled',
}

function mapUserSettingsPayloadToRow(payload, existingRow, userId) {
  const p = { ...(payload ?? {}) }
  const row = {}
  if (userId) row.user_id = userId

  const prefs = {
    ...(existingRow?.preferences && typeof existingRow.preferences === 'object'
      ? existingRow.preferences
      : {}),
  }

  for (const [appKey, col] of Object.entries(USER_SETTINGS_COLUMN_MAP)) {
    if (appKey in p) {
      row[col] = p[appKey] !== false
      prefs[appKey] = p[appKey]
      delete p[appKey]
    }
  }

  if ('edition' in p) {
    // Prefer real column when present; always mirror into preferences for legacy schemas.
    row.edition = p.edition
    prefs.edition = p.edition
    prefs.islamic_mode = p.edition === 'islamic'
    delete p.edition
  }
  if ('timezone' in p) {
    row.timezone = p.timezone
    delete p.timezone
  }

  for (const [key, value] of Object.entries(p)) {
    if (['id', 'user_id', 'created_at', 'updated_at', 'preferences'].includes(key)) continue
    prefs[key] = value
  }

  if (Object.keys(prefs).length > 0) row.preferences = prefs
  return row
}

function mapUserSettingsFromRow(row) {
  if (!row) return row
  const prefs =
    row.preferences && typeof row.preferences === 'object' && !Array.isArray(row.preferences)
      ? row.preferences
      : {}
  return {
    ...row,
    ...prefs,
    // Column wins when present; preferences used as fallback for older rows.
    edition: row.edition ?? prefs.edition ?? null,
    notifications_enabled: row.push_notifications_enabled !== false,
    email_notifications: row.email_notifications_enabled !== false,
    notify_prayer: row.prayer_reminders_enabled !== false,
    notify_events: row.event_reminders_enabled !== false,
    notify_tasks: row.task_due_reminders_enabled !== false,
  }
}

function toDateOnlyString(value) {
  return toLocalDateOnlyString(value)
}

function mapExpenseFromRow(row) {
  if (!row) return row
  const allowed = new Set(['expense', 'income', 'saving', 'zakat', 'sadaqa'])
  const raw = row.type != null ? String(row.type).trim().toLowerCase() : ''
  let type = allowed.has(raw) ? raw : null
  if (!type) {
    const cat = String(row.category || '').toLowerCase()
    if (['salary', 'freelance', 'investment', 'gift'].includes(cat)) type = 'income'
    else if (['emergency', 'goal'].includes(cat)) type = 'saving'
    else type = 'expense'
  }
  return {
    ...row,
    type,
    date: toDateOnlyString(row.date) ?? row.date,
  }
}

function mapReflectionFromRow(row) {
  if (!row) return row
  let body = row.content ?? ''
  let meta = {}
  if (typeof body === 'string' && body.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(body)
      if (parsed && parsed.__vp_journal === 1) {
        meta = parsed.meta && typeof parsed.meta === 'object' ? parsed.meta : {}
        body = typeof parsed.body === 'string' ? parsed.body : ''
      }
    } catch {
      // plain text content
    }
  }
  const date = toDateOnlyString(row.date ?? row.created_at)
  return {
    ...row,
    ...meta,
    content: body,
    date,
    title: meta.title ?? row.title ?? '',
    mood: meta.mood ?? row.mood ?? '',
  }
}

/** Supabase columns → Base44 field names for reads */
function mapRowFromDb(entityName, row) {
  if (!row) return row

  if (entityName === 'UserSettings') {
    return mapUserSettingsFromRow(row)
  }

  if (entityName === 'Event') {
    const start = row.event_date ?? row.start_date ?? row.date
    return {
      ...row,
      start_date: start,
      end_date: row.end_date ?? start,
      source: row.source ?? null,
      external_id: row.external_id ?? null,
      external_calendar_type: row.external_calendar_type ?? null,
      is_all_day: row.is_all_day === true,
    }
  }

  if (entityName === 'Period') {
    return mapPeriodFromRow(row)
  }

  if (entityName === 'HabitCompletion') {
    return mapHabitCompletionFromRow(row)
  }

  if (entityName === 'Reflection') {
    return mapReflectionFromRow(row)
  }

  if (entityName === 'Expense') {
    return mapExpenseFromRow(row)
  }

  if (entityName === 'Task') {
    return {
      ...row,
      description: row.description ?? row.notes ?? '',
      notes: row.notes ?? '',
      category: row.category ?? 'personal',
      estimated_minutes: row.estimated_minutes ?? null,
      due_time: row.due_time ?? '',
      subtasks: Array.isArray(row.subtasks) ? row.subtasks : [],
      tags: Array.isArray(row.tags) ? row.tags : [],
      dependencies: Array.isArray(row.dependencies) ? row.dependencies : [],
      event_id: row.event_id ?? null,
      status: row.status === 'pending' ? 'todo' : row.status,
      priority: mapTaskPriority(row.priority),
    }
  }

  if (entityName === 'Reminder') {
    return {
      ...row,
      description: row.body ?? row.description,
      scheduledAt: row.scheduled_at,
      reminderType: row.reminder_type,
    }
  }

  if (entityName === 'Holiday') {
    let destination = row.destination ?? ''
    let end_date = row.end_date ?? null
    let status = row.status ?? 'planned'
    let budget = row.budget ?? null
    let accommodation = row.accommodation ?? ''
    let flight_details = row.flight_details ?? ''
    let notesText = row.notes ?? ''
    if (typeof row.notes === 'string' && row.notes.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(row.notes)
        if (parsed && typeof parsed === 'object' && parsed._vp_trip) {
          const t = parsed._vp_trip
          if (!destination && t.destination) destination = t.destination
          if (!end_date && t.end_date) end_date = t.end_date
          if (t.status) status = t.status
          if (budget == null && t.budget != null) budget = t.budget
          if (!accommodation && t.accommodation) accommodation = t.accommodation
          if (!flight_details && t.flight_details) flight_details = t.flight_details
          notesText = parsed.text ?? ''
        }
      } catch {
        /* plain notes */
      }
    }
    // Production column is `date`; legacy/repo migrations used holiday_date.
    const start = row.date ?? row.holiday_date ?? row.start_date
    return {
      ...row,
      title: row.name ?? row.title,
      holiday_date: start,
      start_date: start,
      end_date: end_date ?? start,
      destination,
      status,
      budget,
      accommodation,
      flight_details,
      notes: notesText,
      created_by: row.created_by_email ?? row.created_by,
    }
  }

  if (entityName === 'Goal' || entityName === 'LifeGoal') {
    const progress = typeof row.progress === 'number' ? row.progress : 0
    let status = row.status
    if (status === 'active') {
      status = progress > 0 ? 'in_progress' : 'not_started'
    }
    const actionSteps = Array.isArray(row.action_steps)
      ? row.action_steps
      : Array.isArray(row.action_tasks)
        ? row.action_tasks
        : []
    const milestones = Array.isArray(row.milestones) ? row.milestones : []
    return {
      ...row,
      status,
      priority: row.priority ?? 'medium',
      category: row.category ?? 'personal',
      progress,
      progress_percentage: progress,
      due_date: row.target_date ?? row.due_date,
      tags: Array.isArray(row.tags) ? row.tags : [],
      resources_needed: Array.isArray(row.resources_needed) ? row.resources_needed : [],
      action_steps: actionSteps,
      // Alias for LifeGoalDetails / LifeGoalCard
      action_tasks: actionSteps,
      milestones,
      created_date: row.created_at ?? row.created_date,
      updated_date: row.updated_at ?? row.updated_date,
    }
  }

  if (entityName === 'PrayerLog') {
    const prayedAt = row.prayed_at ?? row.date
    return {
      ...row,
      date: prayedAt,
      prayed_at: prayedAt,
      created_date: row.created_at ?? row.created_date,
    }
  }

  if (entityName === 'IslamicEvent') {
    let milestone_type = row.event_type && row.event_type !== 'custom' ? row.event_type : null
    let notes = row.notes ?? null
    const desc = typeof row.description === 'string' ? row.description : ''
    const metaMatch = desc.match(/<!--timeline:(\{[\s\S]*?\})-->/)
    if (metaMatch) {
      try {
        const meta = JSON.parse(metaMatch[1])
        if (meta.milestone_type) milestone_type = meta.milestone_type
        notes = JSON.stringify({ timeline: true, type: meta.milestone_type ?? milestone_type })
      } catch {
        /* ignore */
      }
    }
    return {
      ...row,
      date: row.gregorian_date ?? row.date,
      start_date: row.gregorian_date ?? row.start_date,
      milestone_type: milestone_type ?? row.milestone_type,
      notes: notes ?? row.notes,
      description: desc.replace(/\n?<!--timeline:\{[\s\S]*?\}-->/, '').trim() || row.description,
      created_date: row.created_at ?? row.created_date,
      updated_date: row.updated_at ?? row.updated_date,
    }
  }

  if (entityName === 'Habit') {
    const name = row.name ?? row.title ?? ''
    return {
      ...row,
      name,
      title: name,
      completion_dates: Array.isArray(row.completion_dates) ? row.completion_dates : [],
      created_date: row.created_at ?? row.created_date,
      updated_date: row.updated_at ?? row.updated_date,
    }
  }

  if (entityName === 'NotificationPreference') {
    const metadata =
      row.metadata && typeof row.metadata === 'object' ? row.metadata : {}
    return {
      ...row,
      ...metadata,
      channels: Array.isArray(row.channels) ? row.channels : [],
      created_date: row.created_at ?? row.created_date,
      updated_date: row.updated_at ?? row.updated_date,
    }
  }

  if (entityName === 'Hadith') {
    return {
      ...row,
      english_translation: row.english_translation ?? row.translation ?? '',
      arabic_text: row.arabic_text ?? row.arabic ?? '',
      created_date: row.created_at ?? row.created_date,
      updated_date: row.updated_at ?? row.updated_date,
      hadithNumber: row.hadith_number ?? row.hadithNumber ?? null,
      is_favorite: row.is_favorite !== false,
    }
  }

  if (entityName === 'Comment' || entityName === 'EventComment') {
    const content = row.content ?? row.message ?? ''
    return {
      ...row,
      content,
      message: row.message ?? content,
      author_email: row.author_email,
      author_name: row.author_name,
      user_email: row.user_email ?? row.author_email,
      user_name: row.user_name ?? row.author_name,
      event_id: row.event_id ?? (row.entity_type === 'event' ? row.entity_id : null),
      entity_type: row.entity_type,
      entity_id: row.entity_id,
      context_type: row.context_type ?? row.entity_type,
      context_id: row.context_id ?? row.entity_id,
      created_date: row.created_at ?? row.created_date,
      updated_date: row.updated_at ?? row.updated_date,
    }
  }

  if (entityName === 'SharedFile') {
    return {
      ...row,
      shared_in_event: row.shared_in_event ?? row.event_id,
      created_date: row.created_at ?? row.created_date,
      updated_date: row.updated_at ?? row.updated_date,
    }
  }

  if (entityName === 'TaskShare') {
    return {
      ...row,
      shared_with: row.shared_with ?? row.shared_with_email,
      shared_by: row.shared_by ?? row.shared_by_email,
      created_date: row.created_at ?? row.created_date,
      updated_date: row.updated_at ?? row.updated_date,
    }
  }

  if (entityName === 'EventEdit' || entityName === 'EventLock' || entityName === 'SyncState') {
    return {
      ...row,
      created_date: row.created_at ?? row.created_date,
      updated_date: row.updated_at ?? row.updated_date,
    }
  }

  return {
    ...row,
    created_date: row.created_at ?? row.created_date,
    updated_date: row.updated_at ?? row.updated_date,
  }
}

function mapColumn(column, entityName) {
  const entityAlias = ENTITY_COLUMN_ALIASES[entityName]?.[column]
  if (entityAlias) return entityAlias
  return COLUMN_ALIASES[column] ?? column
}

function parseSortString(sort) {
  if (!sort || typeof sort !== 'string') return null
  const descending = sort.startsWith('-')
  const column = descending ? sort.slice(1) : sort
  return { column, ascending: !descending }
}

function applySort(query, sortField, entityName) {
  const parsed = parseSortString(sortField)
  if (!parsed) return query
  let column = mapColumn(parsed.column, entityName)
  if (column === '__skip__') return query
  if (entityName === 'Goal' && column === 'priority') {
    column = 'target_date'
  }
  if (entityName === 'Task' && column === 'priority') {
    column = 'priority'
  }
  return query.order(column, { ascending: parsed.ascending, nullsFirst: false })
}

function mapGoalStatusValue(value) {
  const map = {
    not_started: 'active',
    in_progress: 'active',
    active: 'active',
    completed: 'completed',
    archived: 'archived',
  }
  if (typeof value === 'string') return map[value] ?? value
  return value
}

function mapTaskStatusFilterValue(value) {
  const map = {
    todo: 'pending',
    pending: 'pending',
    in_progress: 'in_progress',
    completed: 'completed',
    cancelled: 'cancelled',
    blocked: 'pending',
  }
  if (typeof value === 'string') return map[value] ?? value
  return value
}

function applyFilters(query, criteria, entityName) {
  let next = query
  for (const [key, value] of Object.entries(criteria ?? {})) {
    // Skip missing ids — .eq(col, undefined) becomes col=eq.undefined (invalid uuid).
    if (value === undefined || value === null) continue
    if (typeof value === 'string' && (value.trim() === '' || value.trim() === 'undefined' || value.trim() === 'null')) {
      continue
    }
    if (entityName === 'EventComment' && key === 'event_id') {
      if (!isUsableId(value)) continue
      next = next.eq('entity_type', 'event').eq('entity_id', String(value).trim())
      continue
    }
    if (entityName === 'Comment' && key === 'context_id') {
      if (!isUsableId(value)) continue
      next = next.eq('entity_id', String(value).trim())
      continue
    }
    if (entityName === 'Comment' && key === 'context_type') {
      next = next.eq('entity_type', value)
      continue
    }
    if (entityName === 'SharedFile' && key === 'shared_in_event') {
      if (!isUsableId(value)) continue
      next = next.eq('event_id', String(value).trim())
      continue
    }
    if (entityName === 'TaskShare' && (key === 'shared_with' || key === 'shared_by')) {
      next = next.eq(key === 'shared_with' ? 'shared_with_email' : 'shared_by_email', value)
      continue
    }
    if (entityName === 'PrayerLog' && key === 'date') {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        const col = 'prayed_at'
        if (value.$gte != null) next = next.gte(col, value.$gte)
        if (value.$lte != null) next = next.lte(col, value.$lte)
        continue
      }
      if (typeof value === 'string') {
        const day = value.split('T')[0]
        next = next.gte('prayed_at', `${day}T00:00:00`).lt('prayed_at', `${day}T23:59:59.999`)
        continue
      }
    }
    const mappedCol = mapColumn(key, entityName)
    if (mappedCol === '__skip__') {
      continue
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const col = mappedCol
      if (value.$gte != null) next = next.gte(col, value.$gte)
      if (value.$lte != null) next = next.lte(col, value.$lte)
      if (value.$gt != null) next = next.gt(col, value.$gt)
      if (value.$lt != null) next = next.lt(col, value.$lt)
      if (value.$ne != null) next = next.neq(col, value.$ne)
      if (value.$regex != null) {
        next = next.ilike(col, `%${String(value.$regex).replace(/%/g, '')}%`)
        continue
      }
      if (value.$in != null) {
        let values = value.$in
        if (entityName === 'Goal' && key === 'status') {
          values = [...new Set(values.map(mapGoalStatusValue))]
        }
        if (entityName === 'Task' && key === 'status') {
          // UI uses "todo"; DB stores "pending". Include both so legacy rows and
          // freshly mapped rows match Dashboard's activeTasks filter.
          values = [
            ...new Set(
              values.flatMap((v) => {
                const mapped = mapTaskStatusFilterValue(v)
                if (mapped === 'pending' || v === 'todo' || v === 'pending') {
                  return ['pending', 'todo']
                }
                return [mapped]
              })
            ),
          ]
        }
        next = next.in(col, values)
      }
      continue
    }
    if (entityName === 'Goal' && key === 'status') {
      next = next.eq(mappedCol, mapGoalStatusValue(value))
      continue
    }
    if (entityName === 'Task' && key === 'status') {
      next = next.eq(mappedCol, mapTaskStatusFilterValue(value))
      continue
    }
    next = next.eq(mappedCol, value)
  }
  return next
}

/** Resolve list() args: sort-only, sort+limit, filters, or filters+sort+limit */
function resolveListArgs(args) {
  let filters = {}
  let sortField = null
  let limit

  if (args.length === 0) {
    return { filters, sortField, limit }
  }

  if (typeof args[0] === 'string') {
    sortField = args[0]
    if (typeof args[1] === 'number') limit = args[1]
    return { filters, sortField, limit }
  }

  if (args[0] && typeof args[0] === 'object') {
    filters = args[0]
    if (typeof args[1] === 'string') {
      sortField = args[1]
      if (typeof args[2] === 'number') limit = args[2]
    } else if (typeof args[1] === 'number') {
      limit = args[1]
    }
  }

  return { filters, sortField, limit }
}

function resolveEntityKey(name) {
  if (!name || typeof name !== 'string') return null
  if (ENTITY_TABLES[name]) return name
  const capitalized = name.charAt(0).toUpperCase() + name.slice(1)
  if (ENTITY_TABLES[capitalized]) return capitalized
  const singular = capitalized.replace(/s$/, '')
  if (ENTITY_TABLES[singular]) return singular
  return null
}

async function buildListQuery(tableName, entityName, args) {
  const { filters, sortField, limit } = resolveListArgs(args)
  let query = tableFrom(tableName).select('*')
  const userId = await getCurrentUserId()
  query = scopeQueryToCurrentUser(query, entityName, filters, userId)
  query = applyFilters(query, filters, entityName)
  query = applySort(query, sortField, entityName)
  if (typeof limit === 'number') {
    query = query.limit(limit)
  }
  return query
}

function createStubEntityApi() {
  return {
    list: async () => [],
    get: async () => null,
    create: async () => null,
    bulkCreate: async () => [],
    update: async () => null,
    delete: async () => null,
    filter: async () => [],
    subscribe: () => () => {},
  }
}

function subscribeEntity(tableName, entityName, callback) {
  const channel = supabase
    .channel(`vp_${tableName}_${entityName}_${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: FIRSTPARTY_SCHEMA, table: tableName },
      (payload) => {
        const eventType = payload.eventType
        const type =
          eventType === 'INSERT' ? 'create' : eventType === 'UPDATE' ? 'update' : 'delete'
        const raw = payload.new && Object.keys(payload.new).length ? payload.new : payload.old
        callback({
          type,
          id: raw?.id,
          data: mapRowFromDb(entityName, raw),
        })
      }
    )
    .subscribe()
  return () => {
    supabase.removeChannel(channel)
  }
}

async function listDirectoryUsers(criteria = {}) {
  const { data, error } = await supabase.rpc('vp_list_directory_users')
  let users = []
  if (!error && Array.isArray(data)) {
    users = data
  } else if (!error && typeof data === 'string') {
    try {
      users = JSON.parse(data)
    } catch {
      users = []
    }
  } else {
    const { data: auth } = await supabase.auth.getUser()
    const me = mapSupabaseUserToVpUser(auth?.user)
    users = me ? [me] : []
  }

  if (criteria && typeof criteria === 'object') {
    for (const [key, value] of Object.entries(criteria)) {
      users = users.filter((u) => u?.[key] === value)
    }
  }
  return users
}

function createUserEntityApi() {
  return {
    list: async () => listDirectoryUsers(),
    filter: async (criteria = {}) => listDirectoryUsers(criteria),
    get: async (id) => {
      const users = await listDirectoryUsers()
      return users.find((u) => u.id === id) ?? null
    },
    create: async () => {
      throw new Error('entities.User is a directory lookup, not a CRUD entity')
    },
    update: async () => {
      throw new Error('entities.User is a directory lookup, not a CRUD entity')
    },
    delete: async () => {
      throw new Error('entities.User is a directory lookup, not a CRUD entity')
    },
    subscribe: () => () => {},
  }
}

async function insertOrUpdateRow(tableName, entityName, payload) {
  const userId = await getCurrentUserId()
  const row = mapPayloadToRow(entityName, payload, userId)

  if (entityName === 'EventEdit' && row.kind === 'presence' && row.event_id && row.editor_email && row.field) {
    const { data: existing } = await tableFrom(tableName)
      .select('*')
      .eq('event_id', row.event_id)
      .eq('editor_email', row.editor_email)
      .eq('field', row.field)
      .eq('kind', 'presence')
      .limit(1)
    if (existing?.[0]) {
      const { data, error } = await tableFrom(tableName)
        .update(row)
        .eq('id', existing[0].id)
        .select()
      if (error) throw error
      return mapRowFromDb(entityName, data[0])
    }
  }

  if (entityName === 'EventLock' && row.event_id && userId) {
    const { data: existing } = await tableFrom(tableName)
      .select('*')
      .eq('event_id', row.event_id)
      .limit(1)
    if (existing?.[0]) {
      const last = new Date(existing[0].last_active || existing[0].created_at).getTime()
      const stale = Date.now() - last > 90_000
      if (existing[0].user_id === userId || stale) {
        const { data, error } = await tableFrom(tableName)
          .update({ ...row, user_id: userId })
          .eq('id', existing[0].id)
          .select()
        if (error) throw error
        return mapRowFromDb(entityName, data[0])
      }
      return mapRowFromDb(entityName, existing[0])
    }
  }

  if (entityName === 'SyncState' && row.service && userId) {
    const { data: existing } = await tableFrom(tableName)
      .select('*')
      .eq('user_id', userId)
      .eq('service', row.service)
      .limit(1)
    if (existing?.[0]) {
      const { data, error } = await tableFrom(tableName)
        .update(row)
        .eq('id', existing[0].id)
        .select()
      if (error) throw error
      return mapRowFromDb(entityName, data[0])
    }
  }

  const { data, error } = await tableFrom(tableName).insert(row).select()
  if (error) throw error
  return mapRowFromDb(entityName, data[0])
}

// =============================================
// Base44 Compatible Client
// =============================================

export const base44 = {
  // Database operations
  db: {
    from: (table) => {
      console.log(`🔍 Querying: ${table}`)
      return supabase.from(table)
    },
    auth: {
      getUser: async () => {
        const { data: { user } } = await supabase.auth.getUser()
        return user
      },
      getSession: async () => {
        const { data: { session } } = await supabase.auth.getSession()
        return session
      }
    },
    storage: {
      from: (bucket) => supabase.storage.from(bucket)
    }
  },

  // =============================================
  // Authentication
  // =============================================
  
  auth: {
    getCurrentUser: async () => {
      const { data: { user } } = await supabase.auth.getUser()
      return user
    },
    getUser: async () => {
      const { data: { user } } = await supabase.auth.getUser()
      return user
    },
    signIn: async (email, password) => {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      return data
    },
    loginViaEmailPassword: async (email, password) => {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      return data
    },
    signUp: async (email, password, metadata) => {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: metadata }
      })
      if (error) throw error
      return data
    },
    signOut: async () => {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
      return { success: true }
    },
    /** Alias used by older UI — same as signOut */
    logout: async () => {
      const { confirmLogoutIfUnsaved } = await import('./unsaved-work.js')
      if (!confirmLogoutIfUnsaved()) return { success: false, cancelled: true }
      const { error } = await supabase.auth.signOut()
      if (error) throw error
      return { success: true }
    },
    /**
     * GDPR erasure entry point used by AccountDeletionDialog historically.
     * Delegates to deleteUserAccount → /api/account/delete (full vp_* purge).
     */
    deleteMe: async () => {
      const result = await base44.functions.invoke('deleteUserAccount', {})
      const payload = result?.data ?? result
      if (payload && payload.success === false) {
        throw new Error(payload.error || payload.message || 'Account deletion failed')
      }
      return payload
    },
    onAuthStateChange: (callback) => {
      return supabase.auth.onAuthStateChange(callback)
    },
    me: async () => {
      const { data: { user } } = await supabase.auth.getUser()
      const mapped = mapSupabaseUserToVpUser(user)
      if (!mapped) return null

      // Profile photos live in the private `uploads` bucket — metadata stores the
      // durable storage path; re-sign on each me() so the UI never depends on a
      // 1-hour signed URL that was baked into user_metadata at upload time.
      const meta = user?.user_metadata ?? {}
      const storagePath =
        (typeof meta.photo_storage_path === 'string' && meta.photo_storage_path) ||
        (typeof meta.avatar_storage_path === 'string' && meta.avatar_storage_path) ||
        null
      if (storagePath) {
        const { data: signed, error: signError } = await supabase.storage
          .from('uploads')
          .createSignedUrl(storagePath, 60 * 60 * 24 * 7)
        if (!signError && signed?.signedUrl) {
          mapped.photo_url = signed.signedUrl
          mapped.profile_picture = signed.signedUrl
        }
      }

      // Account → Personal Info mirrors to profiles.full_name. Prefer that over
      // OAuth user_metadata.name so the dashboard greeting matches Personal Info.
      try {
        const { data: profile } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', user.id)
          .maybeSingle()
        const fromProfile =
          typeof profile?.full_name === 'string' ? profile.full_name.trim() : ''
        if (fromProfile) mapped.full_name = fromProfile
      } catch {
        // ignore — greeting can still fall back to metadata / email
      }

      return mapped
    },
    isAuthenticated: async () => {
      const { data: { user } } = await supabase.auth.getUser()
      return !!user
    },
    redirectToLogin: (nextPath) => {
      redirectToVpLogin(typeof nextPath === 'string' ? nextPath : '/dashboard')
    },
    redirectToSignup: (nextPath) => {
      redirectToVpSignup(typeof nextPath === 'string' ? nextPath : '/dashboard')
    },
    /**
     * Base44-style flat profile patch → Supabase Auth user_metadata.
     * Callers pass `{ full_name, photo_url, … }`; GoTrue only persists metadata
     * under `{ data: { … } }`. Passing flat keys is a silent no-op (no error).
     */
    updateMe: async (updates) => {
      if (!updates || typeof updates !== 'object') {
        throw new Error('updateMe requires an object')
      }

      // Already shaped for supabase.auth.updateUser
      if (
        Object.prototype.hasOwnProperty.call(updates, 'data') ||
        Object.prototype.hasOwnProperty.call(updates, 'email') ||
        Object.prototype.hasOwnProperty.call(updates, 'password') ||
        Object.prototype.hasOwnProperty.call(updates, 'phone') ||
        Object.prototype.hasOwnProperty.call(updates, 'nonce')
      ) {
        const { data, error } = await supabase.auth.updateUser(updates)
        if (error) throw error
        return data
      }

      const { data, error } = await supabase.auth.updateUser({ data: updates })
      if (error) throw error

      if (typeof updates.full_name === 'string' && data?.user?.id) {
        try {
          await supabase
            .from('profiles')
            .update({ full_name: updates.full_name.trim() })
            .eq('id', data.user.id)
        } catch {
          // Auth metadata is the primary write; profile mirror is best-effort.
        }
      }

      return data
    }
  },

  // =============================================
  // Agents (Base44 SDK parity — WhatsApp + stubs)
  // =============================================

  agents: {
    /**
     * Sync (Base44 contract). Builds a wa.me deep link to the configured bot.
     * Base44 hosted `${server}/api/apps/{id}/agents/{name}/whatsapp?token=…`;
     * we don't have that bridge, so we deep-link WhatsApp with a connect message.
     */
    getWhatsAppConnectURL: (agentName) => {
      return buildWhatsAppConnectURL(agentName)
    },
    getTelegramConnectURL: (agentName) => {
      throw new Error(
        `Telegram connect is not configured for agent "${agentName || 'unknown'}"`
      )
    },
    createConversation: async () => {
      throw new Error('VP_AI_UNAVAILABLE: In-app agents are not available yet.')
    },
    getConversation: async () => undefined,
    getConversations: async () => [],
    listConversations: async () => [],
    addMessage: async () => {
      throw new Error('VP_AI_UNAVAILABLE: In-app agents are not available yet.')
    },
    subscribeToConversation: () => () => {},
  },

  // =============================================
  // Entity CRUD (maps to firstparty tables)
  // =============================================

  list: async (entityName, ...args) => {
    const key = resolveEntityKey(entityName)
    if (!key) {
      console.warn(`⚠️ Entity "${entityName}" not mapped. Add to ENTITY_TABLES`)
      return []
    }
    return base44.entities[key].list(...args)
  },
  
  entities: new Proxy({}, {
    get: (target, entityName) => {
      if (entityName === 'User') {
        return createUserEntityApi()
      }

      const tableName = ENTITY_TABLES[entityName]
      
      if (!tableName) {
        console.warn(`⚠️ Entity "${entityName}" not mapped. Add to ENTITY_TABLES`)
        return createStubEntityApi()
      }
      
      return {
        list: async (...args) => {
          const { data, error } = await buildListQuery(tableName, entityName, args)
          if (error) throw error
          return (data ?? []).map((row) => mapRowFromDb(entityName, row))
        },
        filter: async (criteria = {}, sortField, limit) => {
          let query = tableFrom(tableName).select('*')
          const userId = await getCurrentUserId()
          query = scopeQueryToCurrentUser(query, entityName, criteria, userId)
          query = applyFilters(query, criteria, entityName)
          if (typeof sortField === 'string') {
            query = applySort(query, sortField, entityName)
          }
          if (typeof limit === 'number') {
            query = query.limit(limit)
          }
          const { data, error } = await query
          if (error) throw error
          return (data ?? []).map((row) => mapRowFromDb(entityName, row))
        },
        get: async (id) => {
          const safeId = requireUsableId(entityName, id, 'get')
          const { data, error } = await tableFrom(tableName)
            .select('*')
            .eq('id', safeId)
            .single()
          if (error) throw error
          return mapRowFromDb(entityName, data)
        },
        create: async (payload) => {
          if (
            entityName === 'EventEdit' ||
            entityName === 'EventLock' ||
            entityName === 'SyncState'
          ) {
            const result = await insertOrUpdateRow(tableName, entityName, payload)
            notifyVpEntityChange(entityName, 'create')
            return result
          }
          const userId = await getCurrentUserId()
          let row
          if (entityName === 'UserSettings') {
            row = mapUserSettingsPayloadToRow(payload, null, userId)
          } else {
            row = mapPayloadToRow(entityName, payload, userId)
          }
          let { data, error } = await tableFrom(tableName)
            .insert(row)
            .select()
          // Strip unknown/legacy columns (holiday_date/notes/updated_at) and retry with
          // the production base shape: name + date (+ user_id).
          if (
            error &&
            entityName === 'Holiday' &&
            /holiday_date|notes|recurring_yearly|updated_at|destination|end_date|budget|accommodation|flight_details|status|schema cache|Could not find|does not exist/i.test(
              error.message || ''
            )
          ) {
            const fallback = {
              name: row.name,
              date: row.date ?? row.holiday_date,
            }
            if (row.user_id) fallback.user_id = row.user_id
            if (row.status != null) fallback.status = row.status
            if (row.destination) fallback.destination = row.destination
            if (row.end_date) fallback.end_date = row.end_date
            ;({ data, error } = await tableFrom(tableName).insert(fallback).select())
            // Last resort: absolute minimum columns that exist on the Base44-era stub.
            if (error) {
              const minimal = { name: row.name, date: row.date ?? row.holiday_date }
              if (row.user_id) minimal.user_id = row.user_id
              ;({ data, error } = await tableFrom(tableName).insert(minimal).select())
            }
          }
          // Expense.type may be missing until migration — retry without type, keep save alive.
          if (
            error &&
            entityName === 'Expense' &&
            /type|schema cache|Could not find|does not exist/i.test(error.message || '')
          ) {
            const { type: _dropType, ...withoutType } = row
            ;({ data, error } = await tableFrom(tableName).insert(withoutType).select())
          }
          // Period: production stub only has due_date/name — strip migration columns and retry.
          if (
            error &&
            entityName === 'Period' &&
            /start_date|end_date|cycle_length|period_length|flow|notes|symptoms|schema cache|Could not find|does not exist/i.test(
              error.message || ''
            )
          ) {
            const fallback = {
              name: row.name ?? JSON.stringify({ _vp_period: 1 }),
              due_date: row.due_date ?? row.start_date,
            }
            if (row.user_id) fallback.user_id = row.user_id
            ;({ data, error } = await tableFrom(tableName).insert(fallback).select())
          }
          if (error) throw error
          // Empty representation = insert didn't stick (RLS/select) — never treat as success.
          if (!data?.[0]) {
            throw new Error(
              `${entityName} create returned no row — save was not confirmed. Check permissions and try again.`
            )
          }
          const mapped = mapRowFromDb(entityName, data[0])
          notifyVpEntityChange(entityName, 'create')
          return mapped
        },
        bulkCreate: async (payloads) => {
          if (!Array.isArray(payloads) || payloads.length === 0) return []
          const userId = await getCurrentUserId()
          const rows = payloads.map((payload) => {
            if (entityName === 'UserSettings') {
              return mapUserSettingsPayloadToRow(payload, null, userId)
            }
            return mapPayloadToRow(entityName, payload, userId)
          })
          const { data, error } = await tableFrom(tableName).insert(rows).select()
          if (error) throw error
          const mapped = (data ?? []).map((row) => mapRowFromDb(entityName, row))
          if (mapped.length) notifyVpEntityChange(entityName, 'bulkCreate')
          return mapped
        },
        update: async (id, payload) => {
          const safeId = requireUsableId(entityName, id, 'update')
          let row
          if (entityName === 'UserSettings') {
            const { data: existing, error: readError } = await tableFrom(tableName)
              .select('*')
              .eq('id', safeId)
              .single()
            if (readError) throw readError
            const ownerId = await getCurrentUserId()
            if (ownerId && existing?.user_id && existing.user_id !== ownerId) {
              throw new Error(
                'UserSettings update refused: row belongs to another user (platform-owner RLS must not rewrite other users consents/settings)'
              )
            }
            row = mapUserSettingsPayloadToRow(payload, existing, null)
          } else if (entityName === 'NotificationPreference') {
            const { data: existing, error: readError } = await tableFrom(tableName)
              .select('*')
              .eq('id', safeId)
              .single()
            if (readError) throw readError
            row = mapNotificationPreferencePayloadToRow(payload, existing, null)
          } else {
            if (CURRENT_USER_SCOPED_ENTITIES.has(entityName)) {
              const ownerId = await getCurrentUserId()
              if (ownerId) {
                const { data: existing, error: readError } = await tableFrom(tableName)
                  .select('user_id')
                  .eq('id', safeId)
                  .maybeSingle()
                if (readError) throw readError
                if (existing?.user_id && existing.user_id !== ownerId) {
                  throw new Error(
                    `${entityName} update refused: row belongs to another user`
                  )
                }
              }
            }
            row = mapPayloadToRow(entityName, payload, null)
          }
          let { data, error } = await tableFrom(tableName)
            .update(row)
            .eq('id', safeId)
            .select()
          if (
            error &&
            entityName === 'Holiday' &&
            /holiday_date|notes|recurring_yearly|updated_at|destination|end_date|budget|accommodation|flight_details|status|schema cache|Could not find|does not exist/i.test(
              error.message || ''
            )
          ) {
            const fallback = {}
            if (row.name != null) fallback.name = row.name
            const start = row.date ?? row.holiday_date
            if (start != null) fallback.date = start
            if (row.status != null) fallback.status = row.status
            if (row.destination != null) fallback.destination = row.destination
            if (row.end_date != null) fallback.end_date = row.end_date
            if (row.budget != null) fallback.budget = row.budget
            if (row.accommodation != null) fallback.accommodation = row.accommodation
            if (row.flight_details != null) fallback.flight_details = row.flight_details
            ;({ data, error } = await tableFrom(tableName).update(fallback).eq('id', safeId).select())
          }
          if (
            error &&
            entityName === 'Expense' &&
            /type|schema cache|Could not find|does not exist/i.test(error.message || '')
          ) {
            const { type: _dropType, ...withoutType } = row
            ;({ data, error } = await tableFrom(tableName).update(withoutType).eq('id', safeId).select())
          }
          if (
            error &&
            entityName === 'Period' &&
            /start_date|end_date|cycle_length|period_length|flow|notes|symptoms|schema cache|Could not find|does not exist/i.test(
              error.message || ''
            )
          ) {
            const fallback = {
              name: row.name ?? JSON.stringify({ _vp_period: 1 }),
              due_date: row.due_date ?? row.start_date,
            }
            ;({ data, error } = await tableFrom(tableName).update(fallback).eq('id', safeId).select())
          }
          if (error) throw error
          if (!data?.[0]) {
            throw new Error(
              `${entityName} update returned no row — save was not confirmed. Check permissions and try again.`
            )
          }
          const mapped = mapRowFromDb(entityName, data[0])
          notifyVpEntityChange(entityName, 'update')
          return mapped
        },
        delete: async (id) => {
          const safeId = requireUsableId(entityName, id, 'delete')
          const { error } = await tableFrom(tableName).delete().eq('id', safeId)
          if (error) throw error
          notifyVpEntityChange(entityName, 'delete')
          return { success: true }
        },
        subscribe: (callback) => subscribeEntity(tableName, entityName, callback),
      }
    }
  }),

  // =============================================
  // Functions/Invoke (for AI)
  // =============================================
  
  functions: {
    invoke: async (name, payload) => {
      if (isUnavailableAiFunction(name)) {
        throw new Error('VP_AI_UNAVAILABLE: This AI feature is not available yet.')
      }
      if (aiFunctionNeedsConsent(name)) {
        const { data: { user: consentUser } } = await supabase.auth.getUser()
        await ensureAiDataConsent(consentUser?.id)
      }
      console.log(`📡 Invoke function: ${name}`, payload)
      try {
        const apiBase = getVpApiBaseUrl()
        const response = await fetch(`${apiBase}/api/vagus-planner/functions`, {
          method: 'POST',
          headers: await getVpApiFetchHeaders(),
          credentials: 'include',
          body: JSON.stringify({ function: name, payload: payload ?? {} }),
        })

        const data = await response.json()

        if (!response.ok) {
          const message =
            typeof data?.error === 'string'
              ? data.error
              : `Function "${name}" request failed`
          throw new Error(message)
        }

        return data
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (!/not implemented/i.test(message)) {
          console.error('❌ Error invoking function:', error)
        }
        throw error
      }
    }
  },

  // =============================================
  // Integrations
  // =============================================
  
  integrations: {
    Core: {
      InvokeLLM: async (params) => {
        {
          const { data: { user: consentUser } } = await supabase.auth.getUser()
          await ensureAiDataConsent(consentUser?.id)
        }
        const normalized =
          typeof params === 'string'
            ? { prompt: params }
            : params && typeof params === 'object'
              ? params
              : { prompt: '' }

        const requestBody = {
          prompt: normalized.prompt,
        }
        if (normalized.response_json_schema) {
          requestBody.response_json_schema = normalized.response_json_schema
        }
        if (normalized.add_context_from_internet !== undefined) {
          requestBody.add_context_from_internet = normalized.add_context_from_internet
        }
        if (normalized.model) {
          requestBody.model = normalized.model
        }
        // Optional GDPR Art.9 categories — server blocks if user withdrew consent
        if (Array.isArray(normalized.gdpr_categories) && normalized.gdpr_categories.length > 0) {
          requestBody.gdpr_categories = normalized.gdpr_categories
        }

        console.log('🤖 InvokeLLM:', requestBody)

        try {
          const apiBase = getVpApiBaseUrl()
          const response = await fetch(`${apiBase}/api/vagus-planner/llm`, {
            method: 'POST',
            headers: await getVpApiFetchHeaders(),
            credentials: 'include',
            body: JSON.stringify(requestBody),
          })

          const data = await response.json()

          if (!response.ok) {
            const message =
              typeof data?.error === 'string' ? data.error : 'InvokeLLM request failed'
            throw new Error(message)
          }

          // Plain-text callers (tafsir, chat bubbles) expect a string, not { text }.
          if (
            !requestBody.response_json_schema &&
            data &&
            typeof data === 'object' &&
            typeof data.text === 'string' &&
            Object.keys(data).length === 1
          ) {
            return data.text
          }

          return data
        } catch (error) {
          console.error('❌ Error in InvokeLLM:', error)
          throw error
        }
      },
      UploadFile: async (input) => {
        const file =
          input instanceof Blob || input instanceof File
            ? input
            : input && typeof input === 'object' && input.file instanceof Blob
              ? input.file
              : null
        if (!file) {
          throw new Error('UploadFile requires a File or Blob')
        }

        const { data: { user } } = await supabase.auth.getUser()
        if (!user?.id) {
          throw new Error('Must be signed in to upload files')
        }

        const name =
          file.name ||
          (file.type?.includes('mp4') ? `audio_${Date.now()}.m4a` : `audio_${Date.now()}.webm`)

        const safeName = name.replace(/[^a-zA-Z0-9._-]/g, '_')
        const path = `${user.id}/files/${Date.now()}_${safeName}`

        const { data, error } = await supabase.storage.from('uploads').upload(path, file, {
          contentType: file.type || undefined,
          upsert: false,
        })
        if (error) throw error

        // Private bucket — signed URL only (1h window for server transcription download)
        const { data: signed, error: signError } = await supabase.storage
          .from('uploads')
          .createSignedUrl(data.path, 3600)
        if (signError) throw signError

        const file_url = signed?.signedUrl ?? null
        if (!file_url) {
          throw new Error('Could not create signed URL for uploaded file')
        }

        return { ...data, file_url, storage_path: data.path }
      },
      SendEmail: async (params, subjectArg, bodyArg) => {
        const normalized =
          typeof params === 'string'
            ? { to: params, subject: subjectArg, body: bodyArg }
            : params && typeof params === 'object'
              ? params
              : {}

        const to = typeof normalized.to === 'string' ? normalized.to.trim() : ''
        const subject = typeof normalized.subject === 'string' ? normalized.subject.trim() : ''
        const body = typeof normalized.body === 'string' ? normalized.body : ''
        const replyTo =
          typeof normalized.replyTo === 'string' ? normalized.replyTo.trim() : undefined

        console.log('📧 SendEmail:', { to, subject })

        try {
          const apiBase = getVpApiBaseUrl()
          const response = await fetch(`${apiBase}/api/email`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ to, subject, body, replyTo }),
          })

          const data = await response.json()

          if (!response.ok) {
            const message =
              typeof data?.error === 'string' ? data.error : 'SendEmail request failed'
            throw new Error(message)
          }

          return data
        } catch (error) {
          console.error('❌ Error sending email:', error)
          throw error
        }
      }
    }
  },

  // =============================================
  // Storage
  // =============================================
  
  storage: {
    from: (bucket) => supabase.storage.from(bucket)
  },

  // =============================================
  // Logs
  // =============================================
  
  appLogs: {
    info: (message) => console.log('📋 INFO:', message),
    warn: (message) => console.warn('📋 WARN:', message),
    error: (message) => console.error('📋 ERROR:', message)
  },

  // =============================================
  // Realtime
  // =============================================
  
  realtime: {
    subscribe: (channel, callback) => {
      const subscription = supabase
        .channel(channel)
        .on('*', (payload) => callback(payload))
        .subscribe()
      return subscription
    }
  }
}

// =============================================
// Axios Client Stub (for legacy code)
// =============================================

export const createAxiosClient = (config = {}) => {
  return {
    get: async (url) => {
      console.log(`📡 GET ${url}`)
      try {
        const response = await fetch(url)
        return { data: await response.json() }
      } catch {
        return { data: {} }
      }
    },
    post: async (url, data) => {
      console.log(`📡 POST ${url}`, data)
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        })
        return { data: await response.json() }
      } catch {
        return { data: {} }
      }
    },
    put: async (url, data) => {
      console.log(`📡 PUT ${url}`, data)
      try {
        const response = await fetch(url, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        })
        return { data: await response.json() }
      } catch {
        return { data: {} }
      }
    },
    delete: async (url) => {
      console.log(`📡 DELETE ${url}`)
      try {
        const response = await fetch(url, { method: 'DELETE' })
        return { data: await response.json() }
      } catch {
        return { data: {} }
      }
    }
  }
}

// =============================================
// Export as default for compatibility
// =============================================

export default base44

// Also export as SDK for new code
export const SDK = base44
