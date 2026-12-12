import type Database from 'better-sqlite3-multiple-ciphers'
import {
  detectConference,
  ownMeetingHosts,
  PROVIDER_NAMES,
  type ConferenceLink
} from '@shared/conference'
import type { InvitationChangeField, InvitationView } from '@shared/invitation-types'
import { getSetting } from '../db'
import { conferenceFieldsOf, parseCalendar, splitComponents } from './ics'
import { compareRevision } from './itip'
import type { InvitationRow } from './invitations'
import { listEvents } from './service'

/**
 * What the invitation card shows beyond the invitation itself: the meeting
 * link, what changed since the version before, the user's hours around the
 * event, and where a held answer stands. Everything is computed here so the
 * renderer only draws.
 */

const HOUR = 60 * 60 * 1000
/** The day strip shows the hours from two before the event to five after its start. */
const STRIP_BEFORE = 2 * HOUR
const STRIP_AFTER = 5 * HOUR
const MAX_STRIP_EVENTS = 12

function ownHosts(): string[] {
  return ownMeetingHosts(getSetting('meetings.jitsiServer'), getSetting('meetings.rooms'))
}

function conferenceLink(ics: string): ConferenceLink | null {
  try {
    const { master, overrides } = splitComponents(parseCalendar(ics), 'vevent')
    const comp = master ?? overrides[0]
    return comp ? detectConference(conferenceFieldsOf(comp), ownHosts()) : null
  } catch {
    return null
  }
}

export function conferenceOf(ics: string): InvitationView['conference'] {
  const link = conferenceLink(ics)
  if (!link) return null
  return {
    url: link.url,
    provider: link.provider ? (PROVIDER_NAMES[link.provider] ?? '') : null,
    fromText: link.source !== 'conference' && link.source !== 'vendor'
  }
}

/** The version of this invitation that came before it (same event, older revision). */
export function previousVersion(db: Database.Database, row: InvitationRow): InvitationRow | null {
  if (row.method !== 'REQUEST') return null
  const others = db
    .prepare(
      `SELECT * FROM invitations
        WHERE uid = ? AND recurrence_id IS ? AND method = 'REQUEST' AND id != ?`
    )
    .all(row.uid, row.recurrence_id, row.id) as InvitationRow[]
  let best: InvitationRow | null = null
  for (const other of others) {
    if (compareRevision(other, row) >= 0) continue
    if (!best || compareRevision(other, best) > 0) best = other
  }
  return best
}

/** Whether the organizer moved the event or changed how it repeats. */
export function scheduleDiffers(
  a: Pick<InvitationRow, 'start_utc' | 'end_utc' | 'all_day' | 'start_day' | 'end_day' | 'rrule'>,
  b: Pick<InvitationRow, 'start_utc' | 'end_utc' | 'all_day' | 'start_day' | 'end_day' | 'rrule'>
): boolean {
  return timeDiffers(a, b) || (a.rrule ?? '') !== (b.rrule ?? '')
}

function timeDiffers(
  a: Pick<InvitationRow, 'start_utc' | 'end_utc' | 'all_day' | 'start_day' | 'end_day'>,
  b: Pick<InvitationRow, 'start_utc' | 'end_utc' | 'all_day' | 'start_day' | 'end_day'>
): boolean {
  return (
    a.start_utc !== b.start_utc ||
    a.end_utc !== b.end_utc ||
    a.all_day !== b.all_day ||
    a.start_day !== b.start_day ||
    a.end_day !== b.end_day
  )
}

export function changesBetween(prev: InvitationRow, row: InvitationRow): InvitationChangeField[] {
  const out: InvitationChangeField[] = []
  const text = (v: string | null): string => (v ?? '').trim()
  if (timeDiffers(prev, row)) out.push('time')
  if ((prev.rrule ?? '') !== (row.rrule ?? '')) out.push('repeat')
  if (text(prev.summary) !== text(row.summary)) out.push('summary')
  if (text(prev.location) !== text(row.location)) out.push('location')
  if ((conferenceLink(prev.ics)?.url ?? '') !== (conferenceLink(row.ics)?.url ?? ''))
    out.push('conference')
  if (text(prev.description) !== text(row.description)) out.push('description')
  return out
}

/**
 * The user's own events around the invitation's time, with the ones it
 * overlaps marked. Only for timed events; `ownObjectId` (the event itself,
 * when it is in the calendar already) is left out.
 */
export function dayAround(
  db: Database.Database,
  row: InvitationRow,
  ownObjectId: number | null
): InvitationView['day'] {
  if (row.all_day === 1 || row.start_utc === null) return null
  const start = row.start_utc
  const end = Math.max(row.end_utc ?? start, start)
  const from = start - STRIP_BEFORE
  const to = start + STRIP_AFTER
  const events = listEvents({ rangeStart: from, rangeEnd: to }, db)
    .filter((e) => !e.allDay && e.objectId !== ownObjectId && e.status !== 'CANCELLED')
    .slice(0, MAX_STRIP_EVENTS)
    .map((e) => ({
      summary: e.summary,
      startUtc: e.startUtc,
      endUtc: e.endUtc,
      clash: e.startUtc < end && e.endUtc > start
    }))
  return { startUtc: from, endUtc: to, events }
}

export interface InviteState {
  pending_partstat: string | null
  pending_until: number | null
  pending_opts: string | null
  error: string | null
  silent: number
  auto_applied: number
}

export function inviteState(db: Database.Database, invitationId: number): InviteState | undefined {
  return db.prepare('SELECT * FROM cal_invite_state WHERE invitation_id = ?').get(invitationId) as
    InviteState | undefined
}

/** Mail that carries the newest version of the event this row is about. */
export function newestVersion(db: Database.Database, row: InvitationRow): InvitationView['newer'] {
  const others = db
    .prepare(
      `SELECT i.sequence, i.dtstamp, i.message_id, m.date, m.thread_key FROM invitations i
         JOIN messages m ON m.id = i.message_id
        WHERE i.uid = ? AND i.recurrence_id IS ? AND i.method IN ('REQUEST', 'CANCEL')
          AND i.id != ?`
    )
    .all(row.uid, row.recurrence_id, row.id) as Array<{
    sequence: number
    dtstamp: number | null
    message_id: number
    date: number | null
    thread_key: string
  }>
  let best: (typeof others)[number] | null = null
  for (const other of others) {
    if (compareRevision(other, row) <= 0) continue
    if (!best || compareRevision(other, best) > 0) best = other
  }
  return best && best.message_id !== row.message_id
    ? { messageId: best.message_id, receivedAt: best.date, threadKey: best.thread_key }
    : null
}
