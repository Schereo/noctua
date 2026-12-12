import type { InvitationView } from '@shared/invitation-types'
import type { CardLang, Translate } from './card-text'

/**
 * The words of the week strip: the user's days around an invitation that
 * takes whole days. Pure functions; WeekStrip only lays the result out.
 */

type Week = NonNullable<InvitationView['week']>
type WeekDay = Week['days'][number]

const locale = (lang: CardLang): string => (lang === 'de' ? 'de-DE' : 'en-GB')

/** A date (YYYY-MM-DD) as a point in time that formats to that day in UTC. */
function noonOf(day: string): number {
  return Date.parse(`${day}T12:00:00Z`)
}

export function dayName(day: string, lang: CardLang, long = false): string {
  return new Intl.DateTimeFormat(locale(lang), {
    weekday: long ? 'long' : 'short',
    day: 'numeric',
    ...(long ? { month: 'long' } : {}),
    timeZone: 'UTC'
  }).format(noonOf(day))
}

function dayAndMonth(day: string, lang: CardLang): string {
  return new Intl.DateTimeFormat(locale(lang), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC'
  }).format(noonOf(day))
}

function eventWords(
  event: WeekDay['events'][number],
  t: Translate,
  lang: CardLang,
  timeZone?: string
): string {
  const title = event.summary || t('icWeekNoTitle')
  if (event.allDay) return `${title} (${t('icWeekAllDay')})`
  const time = new Intl.DateTimeFormat(locale(lang), {
    hour: '2-digit',
    minute: '2-digit',
    timeZone
  }).format(event.startUtc)
  return `${title} ${time}`
}

/** What a day's cell says: "free", the one event, or how many. */
export function cellText(day: WeekDay, t: Translate): string {
  if (day.count === 0) return t('icWeekFree')
  if (day.count === 1) return day.events[0]?.summary || t('icWeekOne')
  return t('icWeekCount', { n: day.count })
}

export type CellKind = 'plain' | 'this' | 'clash'

export function cellKind(day: WeekDay): CellKind {
  if (!day.inEvent) return 'plain'
  return day.count > 0 ? 'clash' : 'this'
}

/** The cell in words for screen readers: day, whether the event covers it, what is on it. */
export function cellLabel(day: WeekDay, t: Translate, lang: CardLang): string {
  const parts = [dayName(day.day, lang, true)]
  if (day.inEvent) parts.push(t('icWeekInEvent'))
  parts.push(cellText(day, t))
  return parts.join(', ')
}

export interface WeekSummary {
  /** Own events on the days the event covers */
  busy: number
  text: string
}

/**
 * The line under the strip: what the user already has on the days the event
 * covers, the first three by name. For one day the events carry their time
 * only; for several the day is named too.
 */
export function weekSummary(
  week: Week,
  t: Translate,
  lang: CardLang,
  timeZone?: string
): WeekSummary {
  const single = week.days.length === 1
  const covered = week.days.filter((d) => d.inEvent)
  const busy = covered.reduce((n, d) => n + d.count, 0)
  if (busy === 0) return { busy, text: t(single ? 'icWeekNoneDay' : 'icWeekNoneDays') }
  const named: string[] = []
  for (const day of covered) {
    for (const event of day.events) {
      if (named.length === 3) break
      const words = eventWords(event, t, lang, timeZone)
      named.push(single ? words : `${words} (${dayAndMonth(day.day, lang)})`)
    }
  }
  const list = named.join(single ? ', ' : '; ')
  const more = busy - named.length
  const key = single
    ? busy === 1
      ? 'icWeekBusyDayOne'
      : 'icWeekBusyDay'
    : busy === 1
      ? 'icWeekBusyDaysOne'
      : 'icWeekBusyDays'
  const text = t(key, { n: busy, list })
  return { busy, text: more > 0 ? `${text} ${t('icWeekMore', { n: more })}` : text }
}
