import type Database from 'better-sqlite3-multiple-ciphers'
import type { InvitationView, SchedulingInfo } from '@shared/invitation-types'
import type { CalendarAttendee } from '@shared/calendar-types'
import { eventTimes, parseCalendar, vtimezonesOf } from './ics'
import { occurrenceOf } from './invite-occurrence'
import { attendeeAddresses, organizerOf, pickComponent, ridKey } from './itip'
import { commentOf } from './organizer-tools'
import type { CalObjectRow } from './repo'

/**
 * A guest's proposal for another time (RFC 5546 COUNTER, DECLINECOUNTER), as
 * the cards and the event editor show it. Nothing here changes anything: a
 * proposal is only ever acted on by a click (invite-proposal-actions.ts).
 *
 * A COUNTER counts only when the mail comes from the guest who proposes, that
 * guest is invited to an event the user organizes, and it is about the
 * event's current version (same SEQUENCE). A DECLINECOUNTER counts only when
 * it comes from the organizer of the event in the calendar.
 */

/** What is stored for a proposal the user sent (cal_invite_state.proposal). */
export interface StoredProposal {
  startUtc: number
  endUtc: number
  at: number
  comment: string | null
}

export function parseStoredProposal(json: string | null | undefined): StoredProposal | null {
  if (!json) return null
  try {
    const v = JSON.parse(json) as Partial<StoredProposal>
    if (typeof v.startUtc !== 'number' || typeof v.endUtc !== 'number' || typeof v.at !== 'number')
      return null
    return {
      startUtc: v.startUtc,
      endUtc: v.endUtc,
      at: v.at,
      comment: typeof v.comment === 'string' ? v.comment : null
    }
  } catch {
    return null
  }
}

/** The row fields a proposal view needs (a subset of InvitationRow). */
export interface ProposalRow {
  id: number
  uid: string
  method: string
  sequence: number
  recurrence_id: string | null
  attendees_json: string
  ics: string
  state: string
  responded_at: number | null
  organizer: string | null
  rrule: string | null
  all_day: number
  start_utc: number | null
  created_at: number
}

function firstAttendee(json: string): CalendarAttendee | null {
  try {
    const list = JSON.parse(json) as unknown
    if (!Array.isArray(list)) return null
    const first = list[0] as Partial<CalendarAttendee> | undefined
    return typeof first?.email === 'string' ? (first as CalendarAttendee) : null
  } catch {
    return null
  }
}

/** The time of the stored event, or of one meeting of the series. */
export function eventTimeOf(
  obj: CalObjectRow,
  recurrenceId: string | null
): { startUtc: number; endUtc: number; allDay: boolean } | null {
  try {
    if (recurrenceId) {
      const occ = occurrenceOf(obj.ics, recurrenceId)
      return occ ? { startUtc: occ.startUtc, endUtc: occ.endUtc, allDay: occ.allDay } : null
    }
    const root = parseCalendar(obj.ics)
    const comp = pickComponent(root, null)
    const times = comp ? eventTimes(comp, vtimezonesOf(root)) : null
    return times
      ? { startUtc: times.start.utcMs, endUtc: times.endUtc, allDay: times.start.allDay }
      : null
  } catch {
    return null
  }
}

function guestsOf(obj: CalObjectRow): Set<string> {
  const organizer = organizerOf(obj.ics)
  const guests = attendeeAddresses(obj.ics)
  if (organizer) guests.delete(organizer)
  return guests
}

/** Whether a COUNTER may be acted on: from the proposing guest, for an event the user organizes. */
export function counterTrusted(
  row: Pick<ProposalRow, 'attendees_json'>,
  obj: CalObjectRow | undefined,
  senderAddr: string | null,
  mine: ReadonlySet<string>
): boolean {
  const proposer = firstAttendee(row.attendees_json)?.email.toLowerCase()
  if (!proposer || !obj || senderAddr?.toLowerCase() !== proposer) return false
  if (!mine.has(organizerOf(obj.ics) ?? '')) return false
  return guestsOf(obj).has(proposer)
}

/**
 * The revision (SEQUENCE) a proposal is measured against: that of the meeting's
 * own exception when it has one (the organizer may have changed that meeting
 * since), otherwise that of the event.
 */
export function revisionOf(obj: CalObjectRow, recurrenceId: string | null): number {
  if (!recurrenceId) return obj.sequence
  try {
    const root = parseCalendar(obj.ics)
    const zones = vtimezonesOf(root)
    const own = root
      .getAllSubcomponents('vevent')
      .find((c) => c.hasProperty('recurrence-id') && ridKey(c, zones) === recurrenceId)
    if (!own) return obj.sequence
    const seq = Number(own.getFirstPropertyValue('sequence') ?? 0)
    return Number.isFinite(seq) ? seq : 0
  } catch {
    return obj.sequence
  }
}

/**
 * Whether a COUNTER names what it would move: one meeting that exists in the
 * stored event, or an event that is not a series. A COUNTER without
 * RECURRENCE-ID for a series would move the whole series, and a new series
 * time drops its changed and cancelled meetings; it is never applied.
 */
export function counterScopeOk(obj: CalObjectRow, recurrenceId: string | null): boolean {
  try {
    if (recurrenceId) return occurrenceOf(obj.ics, recurrenceId) !== null
    const master = pickComponent(parseCalendar(obj.ics), null)
    return !!master && !master.hasProperty('rrule') && !master.hasProperty('rdate')
  } catch {
    return false
  }
}

/** The COUNTER card: who proposes what, and where it stands. */
export function counterOf(
  row: ProposalRow,
  obj: CalObjectRow | undefined,
  senderAddr: string | null,
  mine: ReadonlySet<string>
): InvitationView['counter'] {
  if (row.method !== 'COUNTER') return null
  const proposer = firstAttendee(row.attendees_json)
  if (!proposer) return null
  const trusted = counterTrusted(row, obj, senderAddr, mine)
  const status: NonNullable<InvitationView['counter']>['status'] = !trusted
    ? 'untrusted'
    : row.state === 'counter-accepted'
      ? 'accepted'
      : row.state === 'counter-kept'
        ? 'kept'
        : revisionOf(obj!, row.recurrence_id) !== row.sequence
          ? 'outdated'
          : !counterScopeOk(obj!, row.recurrence_id)
            ? 'series'
            : 'open'
  return {
    status,
    proposer: { email: proposer.email.toLowerCase(), name: proposer.name },
    comment: commentOf(row.ics),
    current: trusted ? eventTimeOf(obj!, row.recurrence_id) : null,
    guestCount: trusted ? guestsOf(obj!).size : 0,
    decidedAt: status === 'accepted' || status === 'kept' ? row.responded_at : null
  }
}

/**
 * A verified "keep the time" from the organizer for this proposal: the same
 * meeting (RECURRENCE-ID), the invitation's version or a newer one, and
 * received after the proposal went out.
 */
function keptSince(
  db: Database.Database,
  row: Pick<ProposalRow, 'uid' | 'recurrence_id' | 'sequence' | 'organizer'>,
  since: number
): boolean {
  if (!row.organizer) return false
  return (
    db
      .prepare(
        `SELECT 1 FROM invitations i JOIN messages m ON m.id = i.message_id
          WHERE i.uid = ? AND i.recurrence_id IS ? AND i.method = 'DECLINECOUNTER'
            AND i.sequence >= ? AND i.created_at >= ? AND lower(m.from_addr) = ? LIMIT 1`
      )
      .get(row.uid, row.recurrence_id, row.sequence, since, row.organizer.toLowerCase()) !==
    undefined
  )
}

/**
 * The time the user proposed for this invitation, while it is open: the
 * invitation is current and the organizer has not said they keep the time.
 */
export function myProposalOf(
  db: Database.Database,
  row: ProposalRow,
  outdated: boolean
): InvitationView['myProposal'] {
  if (row.method !== 'REQUEST' || outdated) return null
  const state = db
    .prepare('SELECT proposal FROM cal_invite_state WHERE invitation_id = ?')
    .get(row.id) as { proposal: string | null } | undefined
  const stored = parseStoredProposal(state?.proposal)
  if (!stored || keptSince(db, row, stored.at)) return null
  return stored
}

/**
 * Whether the user can propose another time for this invitation: an event of
 * hours (not whole days), one event or one meeting (never a whole series),
 * and answered by mail (where the calendar server answers, it would not carry
 * a proposal).
 */
export function canProposeFor(
  row: ProposalRow,
  outdated: boolean,
  serverHandlesReply: boolean,
  organizerIsMe: boolean
): boolean {
  return (
    row.method === 'REQUEST' &&
    !outdated &&
    !serverHandlesReply &&
    !organizerIsMe &&
    row.organizer !== null &&
    row.all_day === 0 &&
    row.start_utc !== null &&
    (row.rrule === null || row.recurrence_id !== null)
  )
}

/** The DECLINECOUNTER card: the organizer keeps the time, and which invitation to answer. */
export function keptOf(
  db: Database.Database,
  row: ProposalRow,
  obj: CalObjectRow | undefined,
  senderAddr: string | null
): InvitationView['kept'] {
  if (row.method !== 'DECLINECOUNTER') return null
  const latest = db
    .prepare(
      `SELECT i.id, i.responded_partstat, i.organizer, s.proposal FROM invitations i
         LEFT JOIN cal_invite_state s ON s.invitation_id = i.id
        WHERE i.uid = ? AND i.recurrence_id IS ? AND i.method = 'REQUEST'
        ORDER BY i.sequence DESC, i.dtstamp DESC, i.id DESC LIMIT 1`
    )
    .get(row.uid, row.recurrence_id) as
    | {
        id: number
        responded_partstat: string | null
        organizer: string | null
        proposal: string | null
      }
    | undefined
  // The organizer of the event in the calendar; without one (declined until the
  // organizer decides) the organizer of the invitation the user proposed a time for
  const proposed = parseStoredProposal(latest?.proposal) !== null
  const organizer = obj
    ? organizerOf(obj.ics)
    : proposed
      ? (latest?.organizer?.toLowerCase() ?? null)
      : null
  const trusted =
    organizer !== null &&
    senderAddr?.toLowerCase() === organizer &&
    row.organizer?.toLowerCase() === organizer
  return {
    trusted,
    comment: commentOf(row.ics),
    invitationId: trusted ? (latest?.id ?? null) : null,
    myPartstat: latest?.responded_partstat ?? null
  }
}

/** Open proposals for an event the user organizes, newest per guest (event editor). */
export function openProposals(
  db: Database.Database,
  obj: CalObjectRow,
  mine: ReadonlySet<string>
): SchedulingInfo['proposals'] {
  const rows = db
    .prepare(
      `SELECT i.*, m.from_addr, m.thread_key FROM invitations i
         JOIN messages m ON m.id = i.message_id
        WHERE i.uid = ? AND i.method = 'COUNTER'
          AND i.state NOT IN ('counter-accepted', 'counter-kept')
          AND i.start_utc IS NOT NULL AND i.end_utc IS NOT NULL
        ORDER BY i.created_at, i.id`
    )
    .all(obj.uid) as Array<
    ProposalRow & {
      message_id: number
      from_addr: string | null
      thread_key: string
      end_utc: number
      start_utc: number
    }
  >
  const out = new Map<string, SchedulingInfo['proposals'][number]>()
  for (const row of rows) {
    if (row.sequence !== revisionOf(obj, row.recurrence_id)) continue
    if (!counterTrusted(row, obj, row.from_addr, mine)) continue
    const email = firstAttendee(row.attendees_json)!.email.toLowerCase()
    out.set(email, {
      email,
      startUtc: row.start_utc,
      endUtc: row.end_utc,
      comment: commentOf(row.ics),
      messageId: row.message_id,
      threadKey: row.thread_key
    })
  }
  return [...out.values()]
}

interface DetailRow {
  method: string
  uid: string
  recurrence_id: string | null
  summary: string | null
  location: string | null
  start_utc: number | null
  end_utc: number | null
  all_day: number
  start_day: string | null
  end_day: string | null
  tzid: string | null
}

/**
 * A proposal answer (DECLINECOUNTER) need not carry title or time, and a proposal
 * (COUNTER) need not carry a title: shown with those of the latest invitation for
 * the event. A DECLINECOUNTER's time is the time that stays.
 */
export function withEventDetails<T extends DetailRow>(db: Database.Database, row: T): T {
  const counter = row.method === 'COUNTER'
  if (row.method !== 'DECLINECOUNTER' && !counter) return row
  if (row.summary !== null && (counter || row.start_utc !== null)) return row
  const base = db
    .prepare(
      `SELECT summary, location, start_utc, end_utc, all_day, start_day, end_day, tzid
         FROM invitations WHERE uid = ? AND recurrence_id IS ? AND method = 'REQUEST'
        ORDER BY sequence DESC, dtstamp DESC, id DESC LIMIT 1`
    )
    .get(row.uid, row.recurrence_id) as
    Omit<DetailRow, 'method' | 'uid' | 'recurrence_id'> | undefined
  if (!base) return row
  const out = {
    ...row,
    summary: row.summary ?? base.summary,
    location: row.location ?? base.location
  }
  if (counter || row.start_utc !== null) return out
  return {
    ...out,
    start_utc: base.start_utc,
    end_utc: base.end_utc,
    all_day: base.all_day,
    start_day: base.start_day,
    end_day: base.end_day,
    tzid: base.tzid
  }
}
