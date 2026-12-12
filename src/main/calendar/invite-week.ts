import type Database from 'better-sqlite3-multiple-ciphers'
import type { InvitationView } from '@shared/invitation-types'
import { dateStringToUtcMs, utcMsToDateString, wallToDateString } from './ics'
import type { InvitationRow } from './invitations'
import { listEvents } from './service'
import { resolveZone, systemTimeZone } from './tz'

/**
 * The user's days around an invitation that takes whole days: an all-day
 * event, or one that runs 24 hours or longer. The card shows one day as a
 * sentence and several as a week (the day strip is for hours). Days are the
 * user's own (system zone); `ownObjectId`, the event itself when it is in
 * the calendar already, is left out.
 */

const DAY = 24 * 60 * 60 * 1000
/** Events named per day; the count tells the rest */
const MAX_NAMED = 3
/** The card shows at most two weeks */
const MAX_DAYS = 14

type Row = Pick<InvitationRow, 'start_utc' | 'end_utc' | 'all_day' | 'start_day' | 'end_day'>

/** First and last day the event covers, as dates; null when it is a matter of hours. */
function coveredDays(row: Row, tz: string): { first: string; last: string } | null {
  if (row.all_day === 1) {
    if (!row.start_day) return null
    const first = row.start_day
    // DTEND of an all-day event is the day after its last day
    const lastMs = row.end_day ? dateStringToUtcMs(row.end_day) - DAY : dateStringToUtcMs(first)
    return { first, last: utcMsToDateString(Math.max(lastMs, dateStringToUtcMs(first))) }
  }
  if (row.start_utc === null || row.end_utc === null || row.end_utc - row.start_utc < DAY)
    return null
  const zone = resolveZone(tz)
  return {
    first: wallToDateString(zone.utcToWall(row.start_utc)),
    last: wallToDateString(zone.utcToWall(row.end_utc - 1))
  }
}

export function daysAround(
  db: Database.Database,
  row: Row,
  ownObjectId: number | null,
  tz: string = systemTimeZone()
): InvitationView['week'] {
  const covered = coveredDays(row, tz)
  if (!covered) return null
  const firstMs = dateStringToUtcMs(covered.first)
  const lastMs = dateStringToUtcMs(covered.last)
  const single = firstMs === lastMs
  // One day stands alone; several are shown in their week(s), Monday first
  const fromMs = single ? firstMs : firstMs - ((new Date(firstMs).getUTCDay() + 6) % 7) * DAY
  const wanted = single ? 1 : Math.ceil((lastMs - fromMs + DAY) / (7 * DAY)) * 7
  const count = Math.min(wanted, MAX_DAYS)
  const days = Array.from({ length: count }, (_, i) => utcMsToDateString(fromMs + i * DAY))

  const zone = resolveZone(tz)
  const startOf = (day: string): number => {
    const [y, m, d] = day.split('-').map(Number)
    return zone.wallToUtc({ y, m, d, h: 0, mi: 0, s: 0 })
  }
  const rangeStart = startOf(days[0])
  const rangeEnd = startOf(utcMsToDateString(fromMs + count * DAY))
  const events = listEvents({ rangeStart, rangeEnd, tz }, db).filter(
    (e) => e.objectId !== ownObjectId && e.status !== 'CANCELLED'
  )

  return {
    days: days.map((day) => {
      const dayStart = startOf(day)
      const dayEnd = startOf(utcMsToDateString(dateStringToUtcMs(day) + DAY))
      const own = events.filter((e) =>
        e.allDay
          ? e.startDay !== null && e.endDay !== null && e.startDay <= day && e.endDay > day
          : e.startUtc < dayEnd && (e.endUtc > dayStart || e.startUtc >= dayStart)
      )
      return {
        day,
        inEvent: day >= covered.first && day <= covered.last,
        count: own.length,
        events: own
          .slice(0, MAX_NAMED)
          .map((e) => ({ summary: e.summary, startUtc: e.startUtc, allDay: e.allDay }))
      }
    }),
    // Days of the event beyond what is shown
    daysBeyond: Math.max(0, Math.round((lastMs - (fromMs + (count - 1) * DAY)) / DAY))
  }
}
