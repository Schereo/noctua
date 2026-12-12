import type Database from 'better-sqlite3-multiple-ciphers'
import { isSenderDomainVerified } from '../db/repos/message-headers'
import { myAddresses } from './identity'
import { findObjectByUid, type InvitationRow } from './invitations'
import {
  expandResource,
  parseCalendar,
  recurrenceIdToUtcMs,
  splitComponents,
  vtimezonesOf
} from './ics'
import { scheduleDiffers } from './invite-view'
import {
  buildStoredCopy,
  compareRevision,
  extractItipFields,
  mergeInvitation,
  myPartstatIn,
  organizerOf,
  pickComponent,
  ridKey,
  type Partstat
} from './itip'
import { getCalAccount, getCalendar, serverSchedules } from './repo'
import { applyIcsToObject } from './service'

/**
 * Updates from the organizer of an event that is already in the calendar.
 *
 * A newer version of the event is applied to the stored event without asking
 * when it provably comes from its organizer: the mail's From address is the
 * organizer of the stored event, and the receiving server authenticated that
 * address's domain (DMARC, or an aligned DKIM signature). Anything else stays
 * a card the user decides on.
 *
 * The user's answer is kept, unless the time or the repetition changed: then
 * the event is marked as not answered and the card asks again.
 */

const ANSWERS = new Set(['ACCEPTED', 'TENTATIVE', 'DECLINED'])

function senderVerified(db: Database.Database, messageId: number): string | null {
  const row = db
    .prepare(
      `SELECT m.from_addr, h.raw_headers, h.raw_headers_truncated FROM messages m
         LEFT JOIN message_header_details h ON h.message_id = m.id
        WHERE m.id = ?`
    )
    .get(messageId) as
    | { from_addr: string | null; raw_headers: string | null; raw_headers_truncated: number | null }
    | undefined
  if (!row?.from_addr) return null
  return isSenderDomainVerified(row.raw_headers, row.raw_headers_truncated === 1, row.from_addr)
    ? row.from_addr.toLowerCase()
    : null
}

type Schedule = Parameters<typeof scheduleDiffers>[1]

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * What the calendar holds for the event (or the one meeting of a series) an
 * update is about: its time, and whether the update is newer. Null when the
 * update does not fit the stored event and is left to the user: an older
 * revision, a meeting the series does not have, or one the user removed.
 */
function storedFor(row: InvitationRow, ics: string): Schedule | null {
  const rid = row.recurrence_id
  const stored = extractItipFields(ics, 'REQUEST', rid)
  if (!stored) return null
  const schedule: Schedule = {
    start_utc: stored.startUtc,
    end_utc: stored.endUtc,
    all_day: stored.allDay ? 1 : 0,
    start_day: stored.startDay,
    end_day: stored.endDay,
    rrule: stored.rrule
  }
  if (rid === null) return compareRevision(row, stored) > 0 ? schedule : null

  const root = parseCalendar(ics)
  const zones = vtimezonesOf(root)
  const { master, overrides } = splitComponents(root, 'vevent')
  if (overrides.some((o) => ridKey(o, zones) === rid)) {
    // The meeting already has its own version: the update must be newer than that
    return compareRevision(row, stored) > 0 ? { ...schedule, rrule: row.rrule } : null
  }
  // Only the series is stored: the update must not be older than it, and the
  // meeting must be one the series (still) has
  if (!master || row.sequence < stored.sequence) return null
  const at = recurrenceIdToUtcMs(rid)
  const occurrence = expandResource(root, {
    windowStart: at - DAY_MS,
    windowEnd: at + 3 * DAY_MS
  }).find((o) => o.recurrenceId === rid)
  if (!occurrence) return null
  return {
    start_utc: occurrence.startUtc,
    end_utc: occurrence.endUtc,
    all_day: occurrence.allDay ? 1 : 0,
    start_day: occurrence.startDay,
    end_day: occurrence.endDay,
    rrule: row.rrule
  }
}

function applyUpdate(db: Database.Database, row: InvitationRow, sender: string): void {
  if (row.method !== 'REQUEST') return
  const rid = row.recurrence_id
  // One meeting of a series: only a mail about that meeting alone is applied
  if (rid !== null) {
    const incoming = parseCalendar(row.ics).getAllSubcomponents('vevent')
    if (incoming.length !== 1 || !pickComponent(parseCalendar(row.ics), rid)) return
  }
  if (row.organizer?.toLowerCase() !== sender) return
  const obj = findObjectByUid(db, row.uid)
  if (!obj || organizerOf(obj.ics) !== sender) return
  const mine = myAddresses(db)
  if (mine.has(sender)) return
  const cal = getCalendar(db, obj.calendar_id)
  const account = cal ? getCalAccount(db, cal.account_id) : undefined
  // A scheduling server keeps the attendee's copy up to date itself
  if (!cal || cal.read_only === 1 || !account || serverSchedules(account)) return
  const stored = storedFor(row, obj.ics)
  const me = myPartstatIn(obj.ics, mine, rid)
  if (!stored || !me.hasMe) return

  const moved = scheduleDiffers(row, stored)
  const answered = me.partstat !== null && ANSWERS.has(me.partstat)
  const copy = buildStoredCopy(row.ics, {
    myAddresses: mine,
    partstat: moved ? 'NEEDS-ACTION' : answered ? (me.partstat as Partstat) : undefined,
    scheduleAgentClient: true
  })
  applyIcsToObject(obj.id, mergeInvitation(obj.ics, copy), db)
  db.prepare(
    `INSERT INTO cal_invite_state (invitation_id, auto_applied) VALUES (?, 1)
     ON CONFLICT(invitation_id) DO UPDATE SET auto_applied = 1`
  ).run(row.id)
  if (!moved && answered) {
    // The answer still holds: the new mail shows it instead of asking again
    const earlier = db
      .prepare(
        `SELECT responded_at FROM invitations
          WHERE uid = ? AND (recurrence_id IS NULL OR recurrence_id = ?)
            AND method = 'REQUEST' AND state = 'responded'
          ORDER BY recurrence_id IS NULL, responded_at DESC LIMIT 1`
      )
      .get(row.uid, rid) as { responded_at: number | null } | undefined
    db.prepare(
      `UPDATE invitations SET state = 'responded', responded_partstat = ?, responded_at = ?
        WHERE id = ?`
    ).run(me.partstat, earlier?.responded_at ?? null, row.id)
    db.prepare(
      `UPDATE cal_invite_state SET silent = COALESCE((
          SELECT s.silent FROM cal_invite_state s JOIN invitations i ON i.id = s.invitation_id
           WHERE i.uid = ? AND (i.recurrence_id IS NULL OR i.recurrence_id = ?) AND i.id != ?
           ORDER BY i.recurrence_id IS NULL, i.id DESC LIMIT 1), 0)
        WHERE invitation_id = ?`
    ).run(row.uid, rid, row.id, row.id)
  }
}

/**
 * Applies the invitations of a mail that are verified organizer updates.
 * Called once the mail's headers are stored. Never throws: a broken
 * invitation must not disrupt mail fetching.
 */
export function applyOrganizerUpdates(db: Database.Database, messageId: number): void {
  try {
    const rows = db
      .prepare(`SELECT * FROM invitations WHERE message_id = ? AND method = 'REQUEST'`)
      .all(messageId) as InvitationRow[]
    if (rows.length === 0) return
    const sender = senderVerified(db, messageId)
    if (!sender) return
    for (const row of rows) applyUpdate(db, row, sender)
  } catch (error) {
    console.warn(
      `[invitations] update not applied: ${error instanceof Error ? error.message : String(error)}`
    )
  }
}
