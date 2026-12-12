import type { InvitationView } from '@shared/invitation-types'
import { useI18n, useT } from '@renderer/lib/i18n'
import { Icon } from '@renderer/features/calendar/invite/Icons'
import { cellKind, cellLabel, cellText, dayName, weekSummary } from './week-text'

/**
 * The user's days around an invitation that takes whole days. One day is a
 * sentence; several are a row of days per week with the event's days marked.
 * The line under it says in words what is already on those days, so nothing
 * is told by colour or hatching alone.
 */
export function WeekStrip({ inv }: { inv: InvitationView }): React.JSX.Element | null {
  const t = useT()
  const lang = useI18n((s) => s.lang)
  const week = inv.week
  if (!week || week.days.length === 0) return null
  const single = week.days.length === 1
  const summary = weekSummary(week, t, lang)
  return (
    <div className="inv-day">
      <div className="inv-day-head">
        {single
          ? t('icDayHeading', { day: dayName(week.days[0].day, lang, true) })
          : t(week.days.length > 7 ? 'icWeekHeadingTwo' : 'icWeekHeading')}
      </div>
      {!single && (
        <ul className="inv-week">
          {week.days.map((day) => (
            <li key={day.day} className={`inv-week-day inv-week-${cellKind(day)}`}>
              <span className="sr-only">{cellLabel(day, t, lang)}</span>
              <span className="inv-week-name" aria-hidden="true">
                {dayName(day.day, lang)}
              </span>
              <span className="inv-week-text" aria-hidden="true">
                {cellText(day, t)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className={`inv-dayline ${summary.busy > 0 ? 'inv-dayline-clash' : 'inv-dayline-free'}`}>
        <Icon name={summary.busy > 0 ? 'warning' : 'check'} />
        <span>
          {summary.text}
          {week.daysBeyond > 0 && ` ${t('icWeekBeyond', { n: week.daysBeyond })}`}
        </span>
      </div>
    </div>
  )
}
