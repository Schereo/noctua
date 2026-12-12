import type { InvitationView } from '@shared/invitation-types'
import { useI18n, useT } from '@renderer/lib/i18n'
import { Icon } from '@renderer/features/calendar/invite/Icons'
import { dayHeading, stripLabel, stripModel, timeRange } from './card-text'

/**
 * The user's hours around the invitation: own events, this event, and what
 * it clashes with. The track is a picture (one label for screen readers);
 * the line under it says the same in words, so a clash is never told by
 * colour or hatching alone.
 */
export function DayStrip({
  inv,
  was = null
}: {
  inv: Pick<InvitationView, 'day' | 'startUtc' | 'endUtc' | 'summary'>
  /** A proposal: `inv` holds the proposed time, `was` the event's time as it stands */
  was?: { startUtc: number; endUtc: number } | null
}): React.JSX.Element | null {
  const t = useT()
  const lang = useI18n((s) => s.lang)
  const model = stripModel(inv, t(was ? 'otTimeProposed' : 'icDayThis'), lang, undefined, was)
  if (!model || inv.startUtc === null) return null
  const heading = dayHeading(inv.startUtc, t, lang)
  return (
    <div className="inv-day">
      <div className="inv-day-head">{heading}</div>
      <div className="inv-track" role="img" aria-label={stripLabel(model, heading, t, lang)}>
        {model.hours.map((h) => (
          <span key={h.left} className="inv-tick" style={{ left: `${h.left}%` }} />
        ))}
        {model.blocks.map((b, i) => (
          <span
            key={i}
            className={`inv-ev inv-ev-${b.kind}`}
            style={{ left: `${b.left}%`, width: `${b.width}%` }}
          >
            {b.label}
          </span>
        ))}
      </div>
      <div className="inv-hours" aria-hidden="true">
        {model.hours.map((h) => (
          <span key={h.left} style={{ left: `${h.left}%` }}>
            {h.label}
          </span>
        ))}
      </div>
      {was && (
        <div className="inv-day-legend" aria-hidden="true">
          <span>
            <i className="inv-key inv-key-was" />
            {t('otTimeNow')}
          </span>
          <span>
            <i className="inv-key inv-key-this" />
            {t('otTimeProposed')}
          </span>
        </div>
      )}
      {model.clashes.length > 0 ? (
        model.clashes.map((c, i) => (
          <div key={i} className="inv-dayline inv-dayline-clash">
            <Icon name="warning" />
            <span>
              {t('icDayClashes', {
                event: c.summary || '—',
                time: timeRange(c.startUtc, c.endUtc, lang)
              })}
            </span>
          </div>
        ))
      ) : (
        <div className="inv-dayline inv-dayline-free">
          <Icon name="check" />
          <span>{t(was ? 'otPropFree' : 'icDayFree')}</span>
        </div>
      )}
    </div>
  )
}
