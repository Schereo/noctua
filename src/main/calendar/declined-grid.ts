import type Database from 'better-sqlite3-multiple-ciphers'
import type { CalendarInstance } from '@shared/calendar-types'
import type { DeclinedRow } from './declined'
import { expandResource, parseCalendar, wallToDateString, type Occurrence } from './ics'
import { isValidIana, resolveZone, systemTimeZone } from './tz'

/**
 * Declined events for the calendar grid ("Show declined"). They are drawn
 * only: nothing here is in the calendar, so nothing counts as busy, clashes
 * or reminds. `objectId` is the negative id of the Declined row, which keeps
 * these apart from calendar objects; `status` is DECLINED.
 */

export const DECLINED_STATUS = 'DECLINED'

/** A series shows at most this many declined meetings per window. */
const MAX_PER_SERIES = 400

export interface DeclinedWindow {
  rangeStart: number
  rangeEnd: number
  /** IANA zone for all-day entries (default: system zone) */
  tz?: string
}

type Placed = Pick<Occurrence, 'startUtc' | 'endUtc' | 'allDay' | 'startDay' | 'endDay'>

function instanceOf(row: DeclinedRow, rid: string | null, at: Placed): CalendarInstance {
  return {
    key: `${-row.id}:${rid ?? ''}`,
    objectId: -row.id,
    calendarId: row.calendar_id ?? 0,
    recurrenceId: rid,
    startUtc: at.startUtc,
    endUtc: at.endUtc,
    allDay: at.allDay,
    startDay: at.startDay,
    endDay: at.endDay,
    summary: row.summary ?? '',
    location: null,
    status: DECLINED_STATUS,
    recurring: row.repeats === 1,
    isOverride: false,
    pending: false,
    readOnly: true
  }
}

export function declinedInstances(
  db: Database.Database,
  input: DeclinedWindow
): CalendarInstance[] {
  const { rangeStart, rangeEnd } = input
  if (!(rangeEnd > rangeStart)) return []
  const zone = resolveZone(input.tz && isValidIana(input.tz) ? input.tz : systemTimeZone())
  const firstDay = wallToDateString(zone.utcToWall(rangeStart))
  const lastDay = wallToDateString(zone.utcToWall(rangeEnd - 1))
  const shown = (at: Placed): boolean =>
    at.allDay
      ? at.startDay !== null && at.endDay !== null && at.startDay <= lastDay && at.endDay > firstDay
      : at.startUtc < rangeEnd &&
        (at.endUtc > rangeStart || (at.endUtc === at.startUtc && at.startUtc >= rangeStart))

  // A Restore that is being held still shows: the event is not back yet
  const rows = db
    .prepare(
      `SELECT * FROM cal_declined
       WHERE repeats = 1 OR (start_utc IS NOT NULL AND start_utc < ?
         AND COALESCE(end_utc, start_utc) >= ?)
          OR all_day = 1
       ORDER BY start_utc, id`
    )
    .all(rangeEnd, rangeStart) as DeclinedRow[]

  const out: CalendarInstance[] = []
  for (const row of rows) {
    if (row.repeats !== 1) {
      if (row.start_utc === null) continue
      const at = {
        startUtc: row.start_utc,
        endUtc: row.end_utc ?? row.start_utc,
        allDay: row.all_day === 1,
        startDay: row.start_day,
        endDay: row.end_day
      }
      if (shown(at))
        out.push(instanceOf(row, row.recurrence_id === '' ? null : row.recurrence_id, at))
      continue
    }
    let occurrences: Occurrence[]
    try {
      occurrences = expandResource(parseCalendar(row.ics), {
        windowStart: rangeStart,
        windowEnd: rangeEnd,
        maxCount: MAX_PER_SERIES
      })
    } catch {
      continue
    }
    for (const occ of occurrences) {
      if (shown(occ)) out.push(instanceOf(row, occ.recurrenceId, occ))
    }
  }
  return out.sort((a, b) => a.startUtc - b.startUtc || a.endUtc - b.endUtc)
}
