import type Database from 'better-sqlite3-multiple-ciphers'
import type { DeclinedEvent } from '@shared/invitation-types'

/**
 * Declined events. Declining takes the event out of the calendar and off the
 * server; the invitation it came from is kept here so the Declined list can
 * show it and Restore can put it back. Nothing in this table counts as busy,
 * clashes or reminds.
 */

/** Rows are removed this long after the event ended. */
export const DECLINED_KEEP_MS = 30 * 24 * 60 * 60 * 1000

export interface DeclinedRow {
  id: number
  uid: string
  recurrence_id: string
  ics: string
  summary: string | null
  organizer: string | null
  organizer_name: string | null
  start_utc: number | null
  end_utc: number | null
  all_day: number
  start_day: string | null
  end_day: string | null
  repeats: number
  my_address: string | null
  mail_account_id: number | null
  calendar_id: number | null
  ends_utc: number | null
  declined_at: number
  pending_restore: string | null
  pending_until: number | null
  restore_error: string | null
}

export interface DeclinedInput {
  uid: string
  recurrenceId: string | null
  ics: string
  summary: string | null
  organizer: string | null
  organizerName: string | null
  startUtc: number | null
  endUtc: number | null
  allDay: boolean
  startDay: string | null
  endDay: string | null
  /** A series (answered as a whole): it has no single end */
  repeats: boolean
  myAddress: string | null
  mailAccountId: number | null
  calendarId: number | null
}

export function recordDeclined(
  db: Database.Database,
  input: DeclinedInput,
  now = Date.now()
): void {
  db.prepare(
    `INSERT INTO cal_declined (uid, recurrence_id, ics, summary, organizer, organizer_name,
       start_utc, end_utc, all_day, start_day, end_day, repeats, my_address, mail_account_id,
       calendar_id, ends_utc, declined_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(uid, recurrence_id) DO UPDATE SET
       ics = excluded.ics, summary = excluded.summary, organizer = excluded.organizer,
       organizer_name = excluded.organizer_name, start_utc = excluded.start_utc,
       end_utc = excluded.end_utc, all_day = excluded.all_day, start_day = excluded.start_day,
       end_day = excluded.end_day, repeats = excluded.repeats, my_address = excluded.my_address,
       mail_account_id = excluded.mail_account_id,
       calendar_id = COALESCE(excluded.calendar_id, cal_declined.calendar_id),
       ends_utc = excluded.ends_utc, declined_at = excluded.declined_at`
  ).run(
    input.uid,
    input.recurrenceId ?? '',
    input.ics,
    input.summary,
    input.organizer,
    input.organizerName,
    input.startUtc,
    input.endUtc,
    input.allDay ? 1 : 0,
    input.startDay,
    input.endDay,
    input.repeats ? 1 : 0,
    input.myAddress,
    input.mailAccountId,
    input.calendarId,
    input.repeats ? null : (input.endUtc ?? input.startUtc),
    now
  )
}

/** The event is wanted after all (answered again, restored): forget the decline. */
export function forgetDeclined(
  db: Database.Database,
  uid: string,
  recurrenceId: string | null
): void {
  db.prepare('DELETE FROM cal_declined WHERE uid = ? AND recurrence_id = ?').run(
    uid,
    recurrenceId ?? ''
  )
}

export function getDeclined(db: Database.Database, id: number): DeclinedRow | undefined {
  return db.prepare('SELECT * FROM cal_declined WHERE id = ?').get(id) as DeclinedRow | undefined
}

/** The held Restore of a row: the answer chosen and the calendar, if one was named. */
export function heldRestore(
  row: Pick<DeclinedRow, 'pending_restore'>
): { partstat: 'ACCEPTED' | 'TENTATIVE' | null; calendarId?: number } | null {
  if (!row.pending_restore) return null
  try {
    const value = JSON.parse(row.pending_restore) as { partstat?: unknown; calendarId?: unknown }
    return {
      partstat:
        value.partstat === 'ACCEPTED' || value.partstat === 'TENTATIVE' ? value.partstat : null,
      ...(typeof value.calendarId === 'number' ? { calendarId: value.calendarId } : {})
    }
  } catch {
    return null
  }
}

function toView(row: DeclinedRow): DeclinedEvent {
  const held = heldRestore(row)
  return {
    id: row.id,
    uid: row.uid,
    recurrenceId: row.recurrence_id === '' ? null : row.recurrence_id,
    summary: row.summary,
    organizer: row.organizer ? { email: row.organizer, name: row.organizer_name } : null,
    startUtc: row.start_utc,
    endUtc: row.end_utc,
    allDay: row.all_day === 1,
    startDay: row.start_day,
    endDay: row.end_day,
    repeats: row.repeats === 1,
    declinedAt: row.declined_at,
    removedAt: row.ends_utc === null ? null : row.ends_utc + DECLINED_KEEP_MS,
    pending:
      held && row.pending_until !== null
        ? { partstat: held.partstat, sendsAt: row.pending_until }
        : null,
    restoreError: row.restore_error
  }
}

/** Removes what ended more than 30 days ago; returns how many rows went. */
export function purgeDeclined(db: Database.Database, now = Date.now()): number {
  return db
    .prepare(
      'DELETE FROM cal_declined WHERE ends_utc IS NOT NULL AND ends_utc < ? AND pending_until IS NULL'
    )
    .run(now - DECLINED_KEEP_MS).changes
}

/** The Declined list, soonest event first. Purges expired rows on the way. */
export function listDeclined(db: Database.Database, now = Date.now()): DeclinedEvent[] {
  purgeDeclined(db, now)
  const rows = db
    .prepare('SELECT * FROM cal_declined ORDER BY start_utc IS NULL, start_utc, id')
    .all() as DeclinedRow[]
  return rows.map(toView)
}

export function deleteDeclined(db: Database.Database, id: number): void {
  db.prepare('DELETE FROM cal_declined WHERE id = ?').run(id)
}

export function emptyDeclined(db: Database.Database): void {
  db.prepare('DELETE FROM cal_declined').run()
}
