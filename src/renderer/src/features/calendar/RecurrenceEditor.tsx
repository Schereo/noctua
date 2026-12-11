import type { StringKey } from '@renderer/i18n/strings'
import { useI18n, useT } from '@renderer/lib/i18n'
import { addDays, parseDayKey } from './dates'
import { withFreq, type EventForm } from './event-form'
import { weekdayShort } from './format'
import { MAX_INTERVAL, WEEKDAYS, type RecurrenceFreq, type Weekday } from './rrule'
import { DateField } from './TimeFields'

// Recurrence part of the event editor: frequency, interval, weekdays and end.
// A rule the editor cannot represent is shown as text and kept unchanged.

const FREQ_KEYS: Record<RecurrenceFreq, StringKey> = {
  NONE: 'cvRecNone',
  DAILY: 'cvRecDaily',
  WEEKLY: 'cvRecWeekly',
  MONTHLY: 'cvRecMonthly',
  YEARLY: 'cvRecYearly'
}
const UNIT_KEYS: Record<Exclude<RecurrenceFreq, 'NONE'>, StringKey> = {
  DAILY: 'cvUnitDay',
  WEEKLY: 'cvUnitWeek',
  MONTHLY: 'cvUnitMonth',
  YEARLY: 'cvUnitYear'
}
/** The frequency select alone, for the editor's details row. */
export function RepeatSelect({
  form,
  onChange
}: {
  form: EventForm
  onChange: (f: EventForm) => void
}): React.JSX.Element {
  const t = useT()
  if (form.recCustom !== null) {
    return (
      <select className="paper-input" aria-label={t('cvRepeat')} disabled value="custom">
        <option value="custom">{t('cvRecCustom')}</option>
      </select>
    )
  }
  return (
    <select
      className="paper-input"
      aria-label={t('cvRepeat')}
      value={form.rec.freq}
      onChange={(e) => onChange(withFreq(form, e.target.value as RecurrenceFreq))}
    >
      {(Object.keys(FREQ_KEYS) as RecurrenceFreq[]).map((f) => (
        <option key={f} value={f}>
          {t(FREQ_KEYS[f])}
        </option>
      ))}
    </select>
  )
}

/** Interval, weekdays and end of the recurrence; nothing for a single event. */
export function RepeatDetails({
  form,
  onChange,
  customText
}: {
  form: EventForm
  onChange: (f: EventForm) => void
  customText: string | null
}): React.JSX.Element | null {
  const t = useT()
  const lang = useI18n((s) => s.lang)
  if (customText !== null) {
    return (
      <div className="tint-card" style={{ padding: '8px 10px' }}>
        <div className="mmeta">{t('cvRecCustom')}</div>
        <div style={{ font: '400 var(--fs-xs) var(--mono)', marginTop: 4, wordBreak: 'break-all' }}>
          {customText}
        </div>
        <button
          type="button"
          className="text-btn"
          style={{ marginTop: 4 }}
          onClick={() => onChange({ ...form, recCustom: null })}
        >
          {t('cvRecReplace')}
        </button>
      </div>
    )
  }
  const rec = form.rec
  if (rec.freq === 'NONE') return null
  return (
    <div className="flex flex-col gap-2" style={{ marginTop: 8 }}>
      {
        <>
          <div
            className="flex items-center gap-2"
            style={{ font: '400 var(--fs-xs) var(--serif)' }}
          >
            <span>{t('cvEvery')}</span>
            <input
              type="number"
              min={1}
              max={MAX_INTERVAL}
              className="paper-input"
              style={{ width: 64 }}
              aria-label={t('cvEvery')}
              value={rec.interval}
              onChange={(e) =>
                onChange({
                  ...form,
                  rec: {
                    ...rec,
                    interval: Math.max(1, Math.min(MAX_INTERVAL, +e.target.value || 1))
                  }
                })
              }
            />
            <span>{t(UNIT_KEYS[rec.freq])}</span>
          </div>
          {rec.freq === 'WEEKLY' && (
            <div className="flex gap-1" role="group" aria-label={t('cvOnDays')}>
              {WEEKDAYS.map((d: Weekday, i) => {
                const on = rec.byday.includes(d)
                return (
                  <button
                    key={d}
                    type="button"
                    className="cal-daytoggle"
                    aria-pressed={on}
                    data-on={on}
                    onClick={() => {
                      const byday = on ? rec.byday.filter((x) => x !== d) : [...rec.byday, d]
                      // at least one day stays selected
                      if (byday.length > 0) onChange({ ...form, rec: { ...rec, byday } })
                    }}
                  >
                    {weekdayShort(lang, new Date(2024, 0, 1 + i)).slice(0, 2)}
                  </button>
                )
              })}
            </div>
          )}
          <div className="flex items-center gap-2">
            <select
              className="paper-input"
              style={{ width: 'auto' }}
              aria-label={t('cvRecEnds')}
              value={rec.end.kind}
              onChange={(e) => {
                const kind = e.target.value
                if (kind === 'never') onChange({ ...form, rec: { ...rec, end: { kind: 'never' } } })
                else if (kind === 'count')
                  onChange({ ...form, rec: { ...rec, end: { kind: 'count', count: 10 } } })
                else {
                  const start = parseDayKey(form.startDate)
                  const until = addDays(start, 30)
                  const key = `${until.getFullYear()}-${String(until.getMonth() + 1).padStart(2, '0')}-${String(until.getDate()).padStart(2, '0')}`
                  onChange({ ...form, rec: { ...rec, end: { kind: 'until', date: key } } })
                }
              }}
            >
              <option value="never">{t('cvEndNever')}</option>
              <option value="until">{t('cvEndUntil')}</option>
              <option value="count">{t('cvEndCount')}</option>
            </select>
            {rec.end.kind === 'until' && (
              <DateField
                value={rec.end.date}
                label={t('cvEndUntil')}
                onChange={(date) =>
                  onChange({ ...form, rec: { ...rec, end: { kind: 'until', date } } })
                }
              />
            )}
            {rec.end.kind === 'count' && (
              <input
                type="number"
                min={1}
                max={MAX_INTERVAL}
                className="paper-input"
                style={{ width: 72 }}
                aria-label={t('cvEndCount')}
                value={rec.end.count}
                onChange={(e) =>
                  onChange({
                    ...form,
                    rec: {
                      ...rec,
                      end: {
                        kind: 'count',
                        count: Math.max(1, Math.min(MAX_INTERVAL, +e.target.value || 1))
                      }
                    }
                  })
                }
              />
            )}
          </div>
        </>
      }
    </div>
  )
}
