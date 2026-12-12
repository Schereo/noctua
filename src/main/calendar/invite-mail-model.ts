import ICAL from 'ical.js'
import { detectConference, withoutConferenceText, type ConferenceLink } from '@shared/conference'
import { conferenceFieldsOf, readAttendees, recurrenceIdToUtcMs } from './ics'
import type { MailChanges, MailEvent, MailLang, MailWhen } from './invite-mail'
import { extractItipFields, pickComponent, type ItipSummaryFields, type ParsedIcs } from './itip'

/**
 * Reads an event into the words of the invitation mail: date and time in the
 * event's own zone (the mail cannot know the reader's; their calendar
 * converts), a sentence for the recurrence, guests by name, and what changed
 * between two versions.
 */

const LOCALE: Record<MailLang, string> = { de: 'de-DE', en: 'en-GB' }
const MAX_GUESTS_LISTED = 40
const DAY_MS = 86_400_000

export interface WhenFields {
  startUtc: number | null
  endUtc: number | null
  allDay: boolean
  tzid: string | null
}

function usableZone(tzid: string | null, locale: string): string {
  if (!tzid || tzid === 'UTC') return 'UTC'
  try {
    new Intl.DateTimeFormat(locale, { timeZone: tzid })
    return tzid
  } catch {
    return 'UTC'
  }
}

/** Date, time range and zone of an event for the mail; null without a start. */
export function mailWhen(lang: MailLang, when: WhenFields): MailWhen | null {
  if (when.startUtc === null) return null
  const locale = LOCALE[lang]
  if (when.allDay) {
    const day = new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: 'UTC' })
    const first = day.format(when.startUtc)
    const last =
      when.endUtc !== null && when.endUtc - when.startUtc > DAY_MS
        ? day.format(when.endUtc - DAY_MS)
        : null
    return { date: last ? `${first} – ${last}` : first, time: null, zone: null }
  }
  const zone = usableZone(when.tzid, locale)
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: zone })
  const clock = (ms: number, named: boolean): string =>
    new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: zone,
      ...(named ? { timeZoneName: 'short' } : {})
    }).format(ms)
  const end = when.endUtc !== null && when.endUtc > when.startUtc ? when.endUtc : null
  const city = zone.includes('/')
    ? zone.slice(zone.lastIndexOf('/') + 1).replaceAll('_', ' ')
    : null
  return {
    date: date.format(when.startUtc),
    time: end ? `${clock(when.startUtc, false)} – ${clock(end, true)}` : clock(when.startUtc, true),
    zone: city ? `${lang === 'de' ? 'Zeitzone' : 'Time zone'}: ${city} (${zone})` : null
  }
}

const whenOnOneLine = (when: MailWhen): string =>
  when.time ? `${when.date}, ${when.time}` : when.date

const WEEKDAY_INDEX: Record<string, number> = { MO: 0, TU: 1, WE: 2, TH: 3, FR: 4, SA: 5, SU: 6 }

function joinWords(items: string[], and: string): string {
  return items.length <= 1
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`
}

/**
 * A sentence for the recurrence, e.g. "Every week on Monday, until 29 March
 * 2027". Covers what the editor can build (frequency, interval, weekdays,
 * end); any other rule is named without detail rather than described wrongly.
 */
export function describeRepeat(rrule: string | null, lang: MailLang): string | null {
  if (!rrule) return null
  const generic = lang === 'de' ? 'Serientermin' : 'Recurring event'
  let rule: ICAL.Recur
  try {
    rule = ICAL.Recur.fromString(rrule)
  } catch {
    return generic
  }
  const parts = Object.keys(rule.parts ?? {})
  const freq = rule.freq
  const onlyWeekdays =
    parts.every((p) => p === 'BYDAY') &&
    (rule.parts?.BYDAY ?? []).every((d: string) => d in WEEKDAY_INDEX)
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq) || !onlyWeekdays) return generic
  if (parts.length > 0 && freq !== 'WEEKLY') return generic
  const n = rule.interval || 1
  const unit =
    lang === 'de'
      ? {
          DAILY: ['Jeden Tag', 'Tage'],
          WEEKLY: ['Jede Woche', 'Wochen'],
          MONTHLY: ['Jeden Monat', 'Monate'],
          YEARLY: ['Jedes Jahr', 'Jahre']
        }[freq]
      : {
          DAILY: ['Every day', 'days'],
          WEEKLY: ['Every week', 'weeks'],
          MONTHLY: ['Every month', 'months'],
          YEARLY: ['Every year', 'years']
        }[freq]
  if (!unit) return generic
  let text = n === 1 ? unit[0] : `${lang === 'de' ? 'Alle' : 'Every'} ${n} ${unit[1]}`
  const days: string[] = rule.parts?.BYDAY ?? []
  if (days.length > 0) {
    const name = new Intl.DateTimeFormat(LOCALE[lang], { weekday: 'long', timeZone: 'UTC' })
    // 5 January 1970 was a Monday
    const names = [...days]
      .sort((a, b) => WEEKDAY_INDEX[a] - WEEKDAY_INDEX[b])
      .map((d) => name.format((4 + WEEKDAY_INDEX[d]) * DAY_MS))
    text += ` ${lang === 'de' ? 'am' : 'on'} ${joinWords(names, lang === 'de' ? 'und' : 'and')}`
  }
  if (rule.until) {
    const until = Date.UTC(rule.until.year, rule.until.month - 1, rule.until.day)
    const day = new Intl.DateTimeFormat(LOCALE[lang], { dateStyle: 'long', timeZone: 'UTC' })
    text += `, ${lang === 'de' ? 'bis' : 'until'} ${day.format(until)}`
  } else if (rule.count) {
    text += lang === 'de' ? `, ${rule.count}-mal` : `, ${rule.count} times`
  }
  return text
}

/** The time of one occurrence of a series: its own start, the series' length. */
function occurrenceTime(series: WhenFields, startUtc: number): WhenFields {
  const length =
    series.startUtc !== null && series.endUtc !== null ? series.endUtc - series.startUtc : null
  return { ...series, startUtc, endUtc: length === null ? null : startUtc + length }
}

export interface EventForMail {
  event: MailEvent
  /** Guests by name, optional ones marked; the organizer is left out */
  guests: string[]
  notes: string | null
  conference: ConferenceLink | null
  /** The fields the mail was read from (start, end, zone) */
  fields: ItipSummaryFields
}

/** The event of a calendar object in the words of the mail. null if it has no usable event. */
export function eventForMail(
  ics: ParsedIcs,
  lang: MailLang,
  recurrenceId: string | null = null
): EventForMail | null {
  const fields = extractItipFields(ics, 'PUBLISH', recurrenceId)
  if (!fields) return null
  const root = typeof ics === 'string' ? new ICAL.Component(ICAL.parse(ics)) : ics
  const comp = pickComponent(root, recurrenceId)
  if (!comp) return null
  const conference = detectConference(conferenceFieldsOf(comp))
  // Noctua repeats the address in LOCATION and DESCRIPTION; the mail shows it once, in its own row
  const text =
    conference?.source === 'conference'
      ? withoutConferenceText(fields.location, fields.description, conference.url)
      : { location: fields.location, description: fields.description }
  const organizer = fields.organizer?.email ?? null
  const invited = readAttendees(comp).filter((a) => a.email.toLowerCase() !== organizer)
  const guests = invited
    .slice(0, MAX_GUESTS_LISTED)
    .map((a) => `${a.name?.trim() || a.email}${a.role === 'OPT-PARTICIPANT' ? ' (optional)' : ''}`)
  if (invited.length > MAX_GUESTS_LISTED) guests.push(`+${invited.length - MAX_GUESTS_LISTED}`)
  // One occurrence that has no exception yet: the series supplies the details,
  // the occurrence its own time. Otherwise the series' first date would read
  // as the time "before" in the update.
  const standsIn = recurrenceId !== null && fields.recurrenceId !== recurrenceId
  const when =
    standsIn && fields.startUtc !== null
      ? occurrenceTime(fields, recurrenceIdToUtcMs(recurrenceId))
      : fields
  return {
    event: {
      title: fields.summary,
      when: mailWhen(lang, when),
      location: text.location,
      link: conference?.url ?? null,
      // A single occurrence does not repeat, whether it has an exception or not
      repeats: recurrenceId === null ? describeRepeat(fields.rrule, lang) : null
    },
    guests,
    notes: text.description,
    conference,
    fields
  }
}

const same = (a: string | null, b: string | null): boolean =>
  (a?.trim() ?? '') === (b?.trim() ?? '')

/** What a guest sees differently in `after`, with the previous values. */
export function mailChanges(before: EventForMail, after: EventForMail): MailChanges {
  const changes: MailChanges = {}
  const was = before.event
  const now = after.event
  if (was.when && now.when && whenOnOneLine(was.when) !== whenOnOneLine(now.when))
    changes.when = whenOnOneLine(was.when)
  else if (!same(was.repeats, now.repeats) && was.when) changes.when = whenOnOneLine(was.when)
  if (!same(was.title, now.title)) changes.title = was.title
  if (!same(was.location, now.location)) changes.location = was.location
  if (!same(was.link, now.link)) changes.link = was.link
  if (!same(before.notes, after.notes)) changes.notes = true
  return changes
}
