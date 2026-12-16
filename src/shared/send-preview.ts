/**
 * What saving an event with guests will send, and to whom, before anything
 * is sent. The editor shows the result above its buttons; the main process
 * decides the same way when it queues the mails (organizer.ts), so the line
 * and the outcome agree.
 */

/** A change guests can see that does not move the event. */
export type DetailField = 'title' | 'notes' | 'place' | 'link'

export interface SendPreviewInput {
  /** The event exists already (edit) or is being created */
  existing: boolean
  /** The user organizes the event; false for events others invited to */
  organizerIsMe: boolean
  /** The calendar server sends invitations for this account */
  serverSends: boolean
  /** Setting `calendar.guestUpdates` */
  mode: 'ask' | 'auto'
  /** "Save without notifying" chosen for this save */
  silent: boolean
  /** Guests as they will be after the save, without the user's own addresses */
  guests: string[]
  /** Guests added in this edit (subset of `guests`) */
  added: string[]
  /** Guests removed in this edit */
  removed: string[]
  /** Date, time, length or recurrence changed */
  scheduleChanged: boolean
  /** Title, notes, place or link changed */
  detailFields: DetailField[]
  /** Something only the user sees changed (reminder, calendar colour, show as) */
  privateChanged: boolean
}

export type SendPreview =
  /** No guests, or not the organizer: nothing to say */
  | { kind: 'none' }
  | { kind: 'invite'; to: string[] }
  | { kind: 'reschedule'; to: string[]; added: string[]; removed: string[] }
  | {
      kind: 'details'
      to: string[]
      fields: DetailField[]
      added: string[]
      removed: string[]
    }
  /** Mode 'ask': the prompt on save decides */
  | { kind: 'ask'; to: string[]; fields: DetailField[]; added: string[]; removed: string[] }
  | { kind: 'guests-only'; added: string[]; removed: string[]; others: number }
  | { kind: 'server'; to: string[] }
  | { kind: 'silent' }
  | { kind: 'unchanged'; privateChanged: boolean }

/**
 * Addresses that get the invitation mails: every guest except the organizer.
 * The user's other own addresses count as guests, as in the main process.
 */
export function guestsBesidesOrganizer(
  addresses: readonly string[],
  organizer: string | null
): string[] {
  const org = organizer?.trim().toLowerCase() ?? null
  return addresses.filter((a) => a.trim().toLowerCase() !== org)
}

/** The primary button's label. */
export type SaveAction = 'save' | 'send' | 'send-update' | 'silent'

export function sendPreview(input: SendPreviewInput): SendPreview {
  const { guests, added, removed } = input
  if (!input.organizerIsMe) return { kind: 'none' }
  if (guests.length === 0 && removed.length === 0) return { kind: 'none' }
  const existingGuests = guests.filter((g) => !added.includes(g))
  const guestsChanged = added.length > 0 || removed.length > 0
  const changed = input.scheduleChanged || input.detailFields.length > 0 || guestsChanged

  if (!input.existing) {
    if (input.serverSends) return { kind: 'server', to: guests }
    return input.silent ? { kind: 'silent' } : { kind: 'invite', to: guests }
  }
  if (!changed) return { kind: 'unchanged', privateChanged: input.privateChanged }
  if (input.serverSends) return { kind: 'server', to: [...guests, ...removed] }
  if (input.silent) return { kind: 'silent' }
  if (input.scheduleChanged)
    return existingGuests.length > 0
      ? { kind: 'reschedule', to: existingGuests, added, removed }
      : { kind: 'guests-only', added, removed, others: 0 }
  if (input.detailFields.length > 0 && existingGuests.length > 0) {
    const rest = { to: existingGuests, fields: input.detailFields, added, removed }
    return input.mode === 'auto' ? { kind: 'details', ...rest } : { kind: 'ask', ...rest }
  }
  return { kind: 'guests-only', added, removed, others: existingGuests.length }
}

export function saveAction(preview: SendPreview): SaveAction {
  switch (preview.kind) {
    case 'invite':
    case 'guests-only':
      return 'send'
    case 'reschedule':
    case 'details':
      return 'send-update'
    case 'silent':
      return 'silent'
    default:
      return 'save'
  }
}

/**
 * `notifyAttendees` for the save. In mode 'ask' the prompt's answer is passed
 * as `answer`; without one the details are saved and only added and removed
 * guests hear of it.
 */
export function notifyOption(preview: SendPreview, answer?: boolean): boolean | undefined {
  switch (preview.kind) {
    case 'silent':
      return false
    case 'ask':
      return answer
    case 'details':
      return true
    default:
      return undefined
  }
}

const SCHEDULE_KEYS = ['time', 'rrule'] as const
const DETAIL_KEYS: Record<string, DetailField> = {
  summary: 'title',
  description: 'notes',
  location: 'place',
  conference: 'link'
}
const GUEST_KEYS = new Set(['attendees', 'organizer'])

/** Sorts the changed fields of an edit (keys of the patch) into what the preview needs. */
export function classifyChanges(changedKeys: readonly string[]): {
  scheduleChanged: boolean
  detailFields: DetailField[]
  privateChanged: boolean
} {
  const detailFields: DetailField[] = []
  for (const [key, field] of Object.entries(DETAIL_KEYS)) {
    if (changedKeys.includes(key)) detailFields.push(field)
  }
  return {
    scheduleChanged: SCHEDULE_KEYS.some((k) => changedKeys.includes(k)),
    detailFields,
    privateChanged: changedKeys.some(
      (k) =>
        !(k in DETAIL_KEYS) &&
        !GUEST_KEYS.has(k) &&
        !(SCHEDULE_KEYS as readonly string[]).includes(k)
    )
  }
}
