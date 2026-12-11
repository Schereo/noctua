import type Database from 'better-sqlite3-multiple-ciphers'
import { isSenderDomainVerified } from '../db/repos/message-headers'
import { myAddresses } from './identity'
import { findObjectByUid, type InvitationRow } from './invitations'
import { scheduleDiffers } from './invite-view'
import {
  buildStoredCopy,
  compareRevision,
  extractItipFields,
  mergeInvitation,
  myPartstatIn,
  organizerOf,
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

function applyUpdate(db: Database.Database, row: InvitationRow, sender: string): void {
  // One meeting of a series is left to the user: the series may have moved on
  if (row.method !== 'REQUEST' || row.recurrence_id !== null) return
  if (row.organizer?.toLowerCase() !== sender) return
  const obj = findObjectByUid(db, row.uid)
  if (!obj || organizerOf(obj.ics) !== sender) return
  const mine = myAddresses(db)
  if (mine.has(sender)) return
  const cal = getCalendar(db, obj.calendar_id)
  const account = cal ? getCalAccount(db, cal.account_id) : undefined
  // A scheduling server keeps the attendee's copy up to date itself
  if (!cal || cal.read_only === 1 || !account || serverSchedules(account)) return
  const stored = extractItipFields(obj.ics, 'REQUEST')
  const me = myPartstatIn(obj.ics, mine, null)
  if (!stored || !me.hasMe) return
  if (compareRevision(row, stored) <= 0) return

  const moved = scheduleDiffers(row, {
    start_utc: stored.startUtc,
    end_utc: stored.endUtc,
    all_day: stored.allDay ? 1 : 0,
    start_day: stored.startDay,
    end_day: stored.endDay,
    rrule: stored.rrule
  })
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
          WHERE uid = ? AND recurrence_id IS NULL AND method = 'REQUEST' AND state = 'responded'
          ORDER BY responded_at DESC LIMIT 1`
      )
      .get(row.uid) as { responded_at: number | null } | undefined
    db.prepare(
      `UPDATE invitations SET state = 'responded', responded_partstat = ?, responded_at = ?
        WHERE id = ?`
    ).run(me.partstat, earlier?.responded_at ?? null, row.id)
    db.prepare(
      `UPDATE cal_invite_state SET silent = COALESCE((
          SELECT s.silent FROM cal_invite_state s JOIN invitations i ON i.id = s.invitation_id
           WHERE i.uid = ? AND i.recurrence_id IS NULL AND i.id != ? ORDER BY i.id DESC LIMIT 1), 0)
        WHERE invitation_id = ?`
    ).run(row.uid, row.id, row.id)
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
