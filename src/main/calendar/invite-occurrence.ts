import type Database from 'better-sqlite3-multiple-ciphers'
import ICAL from 'ical.js'
import { UserError } from '@shared/errors'
import type { InvitationView, RsvpPartstat } from '@shared/invitation-types'
import type { EditContext } from './edit'
import {
  eventTimes,
  expandResource,
  parseCalendar,
  readAttendees,
  serializeCalendar,
  splitComponents,
  vtimezonesOf,
  type Occurrence
} from './ics'
import { ridKey, setAttendeePartstat } from './itip'

/**
 * Answering one meeting of a series that is in the calendar ("Only this
 * one"): the series keeps the answer it has, the one meeting gets its own.
 */

const DAY_MS = 24 * 60 * 60 * 1000
/** How far ahead the next meeting of a series is looked for. */
const LOOK_AHEAD_MS = 400 * DAY_MS
const MAX_EXCEPTIONS = 3

function occurrencesFrom(ics: string, from: number, maxCount: number): Occurrence[] {
  return expandResource(parseCalendar(ics), {
    windowStart: from,
    windowEnd: from + LOOK_AHEAD_MS,
    maxCount
  })
}

/** The meeting of the stored series with this RECURRENCE-ID, if the series (still) has it. */
export function occurrenceOf(ics: string, recurrenceId: string): Occurrence | null {
  const at = Date.parse(
    /^\d{4}-\d{2}-\d{2}$/.test(recurrenceId) ? `${recurrenceId}T00:00:00Z` : recurrenceId
  )
  if (!Number.isFinite(at)) return null
  const root = parseCalendar(ics)
  // A meeting moved to another day is found where it is now, not only at its RECURRENCE-ID
  const zones = vtimezonesOf(root)
  const moved = root
    .getAllSubcomponents('vevent')
    .find((c) => c.hasProperty('recurrence-id') && ridKey(c, zones) === recurrenceId)
  const movedTo = moved ? eventTimes(moved, zones)?.start.utcMs : undefined
  const from = Math.min(at, movedTo ?? at)
  const to = Math.max(at, movedTo ?? at)
  return (
    expandResource(root, { windowStart: from - 2 * DAY_MS, windowEnd: to + 3 * DAY_MS }).find(
      (o) => o.recurrenceId === recurrenceId
    ) ?? null
  )
}

/** The next meeting of the stored series, for "Only this one · {date}". */
export function nextOccurrence(ics: string, now: number): InvitationView['nextOccurrence'] {
  const next = occurrencesFrom(ics, now, 1)[0]
  if (!next?.recurrenceId) return null
  return {
    recurrenceId: next.recurrenceId,
    startUtc: next.startUtc,
    endUtc: next.endUtc,
    allDay: next.allDay,
    startDay: next.startDay
  }
}

/**
 * Coming meetings of the series the user answered differently from the series
 * itself, declined ones included (they are no longer in the stored series).
 */
export function occurrenceAnswers(
  db: Database.Database,
  uid: string,
  ics: string,
  mine: ReadonlySet<string>,
  now: number
): InvitationView['occurrenceAnswers'] {
  const root = parseCalendar(ics)
  const zones = vtimezonesOf(root)
  const { master, overrides } = splitComponents(root, 'vevent')
  const answerIn = (comp: ICAL.Component): string | null =>
    readAttendees(comp).find((a) => mine.has(a.email.toLowerCase()))?.partstat ?? null
  const series = master ? answerIn(master) : null
  const out: InvitationView['occurrenceAnswers'] = []
  for (const occ of occurrencesFrom(ics, now, 60)) {
    if (!occ.isOverride || !occ.recurrenceId) continue
    const own = answerIn(occ.comp)
    if (own === null || own === series) continue
    if (own !== 'ACCEPTED' && own !== 'TENTATIVE') continue
    if (!overrides.some((o) => ridKey(o, zones) === occ.recurrenceId)) continue
    out.push({ recurrenceId: occ.recurrenceId, startUtc: occ.startUtc, partstat: own })
  }
  const declined = db
    .prepare(
      `SELECT recurrence_id, start_utc FROM cal_declined
        WHERE uid = ? AND recurrence_id != '' AND start_utc >= ? AND pending_until IS NULL`
    )
    .all(uid, now) as Array<{ recurrence_id: string; start_utc: number }>
  for (const row of declined)
    out.push({ recurrenceId: row.recurrence_id, startUtc: row.start_utc, partstat: 'DECLINED' })
  return out.sort((a, b) => a.startUtc - b.startUtc).slice(0, MAX_EXCEPTIONS)
}

/**
 * The stored series with the user's answer set on one meeting, and that
 * meeting alone as an invitation (for the reply, and for the Declined list to
 * restore from). Throws when the series does not have the meeting.
 */
export function answerOneMeeting(
  ics: string,
  mine: ReadonlySet<string>,
  partstat: RsvpPartstat,
  recurrenceId: string,
  ctx: EditContext
): { ics: string; meetingIcs: string; occurrence: Occurrence } {
  const occurrence = occurrenceOf(ics, recurrenceId)
  if (!occurrence)
    throw new UserError(
      'Diesen Termin gibt es in der Serie nicht (mehr)',
      'The series does not have this meeting (any more)'
    )
  const res = setAttendeePartstat(ics, mine, partstat, recurrenceId, ctx)
  if (!res.matched)
    throw new UserError(
      'Deine Adresse wurde in der Einladung nicht gefunden',
      'Your address is not in the invitation'
    )
  const root = parseCalendar(res.ics)
  const zones = vtimezonesOf(root)
  for (const ev of root.getAllSubcomponents('vevent')) {
    if (!ev.hasProperty('recurrence-id') || ridKey(ev, zones) !== recurrenceId)
      root.removeSubcomponent(ev)
  }
  if (root.getAllSubcomponents('vevent').length !== 1)
    throw new UserError(
      'Dieser Termin konnte nicht einzeln beantwortet werden',
      'This meeting could not be answered on its own'
    )
  root.updatePropertyWithValue('method', 'REQUEST')
  return { ics: res.ics, meetingIcs: serializeCalendar(root), occurrence }
}

/**
 * Whether the organizer already has this answer for the meeting, so the same
 * answer again changes nothing: the server keeps it, a silent answer stays
 * silent, and by mail only when the last answer went out and did not fail.
 */
export function organizerHas(
  db: Database.Database,
  uid: string,
  recurrenceId: string,
  partstat: RsvpPartstat,
  opts: { path: 'server' | 'imip' | 'local'; silent: boolean; replyFailed: boolean }
): boolean {
  if (opts.path === 'server' || opts.silent) return true
  const last = db
    .prepare(
      'SELECT partstat, silent FROM cal_occurrence_reply WHERE uid = ? AND recurrence_id = ?'
    )
    .get(uid, recurrenceId) as { partstat: string; silent: number } | undefined
  return last?.partstat === partstat && last.silent === 0 && !opts.replyFailed
}

export function recordOccurrenceReply(
  db: Database.Database,
  uid: string,
  recurrenceId: string,
  partstat: RsvpPartstat,
  silent: boolean,
  now: number
): void {
  db.prepare(
    `INSERT INTO cal_occurrence_reply (uid, recurrence_id, partstat, silent, answered_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(uid, recurrence_id) DO UPDATE SET
       partstat = excluded.partstat, silent = excluded.silent, answered_at = excluded.answered_at`
  ).run(uid, recurrenceId, partstat, silent ? 1 : 0, now)
}
