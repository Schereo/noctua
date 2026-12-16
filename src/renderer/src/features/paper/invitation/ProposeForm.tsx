import { useId, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { InvitationView, RsvpPartstat } from '@shared/invitation-types'
import { invoke } from '@renderer/lib/ipc'
import { useT } from '@renderer/lib/i18n'
import { toast } from '@renderer/stores/toast'
import {
  isCompleteDay,
  localWall,
  parseTimeInput,
  systemTz,
  wallToUtc
} from '@renderer/features/calendar/dates'
import { DateField } from '@renderer/features/calendar/TimeFields'
import { DayStrip } from './DayStrip'

/**
 * "Propose a new time" as a guest: a day and a time, the user's day around
 * it, a message, and the answer the organizer gets for the time as it stands.
 * Sent at once; the event stays where it is until the organizer moves it.
 */

const HOUR = 60 * 60 * 1000

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : ''
}

export function ProposeForm({
  inv,
  organizer,
  answerAs,
  calendarId,
  onDone
}: {
  inv: InvitationView
  organizer: string
  /** "Answer as" chosen on the card: answer and proposal go out with it */
  answerAs: string | null
  /** Calendar chosen on the card, for an invitation not yet in the calendar */
  calendarId: number | null
  onDone: () => void
}): React.JSX.Element {
  const t = useT()
  // canPropose holds only for an invitation with a time
  const start0 = inv.startUtc ?? 0
  const end0 = inv.endUtc ?? start0 + HOUR
  const wall = localWall(start0)
  const [day, setDay] = useState(wall.slice(0, 10))
  const [from, setFrom] = useState(wall.slice(11, 16))
  const [to, setTo] = useState(localWall(end0).slice(11, 16))
  const [message, setMessage] = useState('')
  const [answer, setAnswer] = useState<RsvpPartstat>(
    inv.respondedPartstat === 'ACCEPTED' || inv.respondedPartstat === 'DECLINED'
      ? inv.respondedPartstat
      : 'TENTATIVE'
  )
  const [busy, setBusy] = useState(false)
  const ids = { day: useId(), from: useId(), to: useId(), message: useId(), answer: useId() }
  const first = organizer.split(/\s+/)[0] || organizer

  const range = useMemo(() => {
    const f = parseTimeInput(from)
    const e = parseTimeInput(to)
    if (!f || !e || !isCompleteDay(day)) return null
    const tz = systemTz()
    const startUtc = wallToUtc(`${day}T${f}:00`, tz)
    let endUtc = wallToUtc(`${day}T${e}:00`, tz)
    // An end before the start runs past midnight
    if (endUtc <= startUtc) endUtc += 24 * HOUR
    return { startUtc, endUtc }
  }, [day, from, to])
  const unchanged = range !== null && range.startUtc === start0 && range.endUtc === end0

  // The user's own events around the proposed time, without this event
  const own = inv.localEvent?.objectId ?? null
  const strip = useQuery({
    queryKey: ['calendar', 'proposal-day', range?.startUtc ?? 0, range?.endUtc ?? 0, own],
    enabled: range !== null,
    queryFn: async () => {
      const r = range!
      const window = { startUtc: r.startUtc - 2 * HOUR, endUtc: r.startUtc + 5 * HOUR }
      const res = await invoke('calendar:events:list', {
        rangeStart: window.startUtc,
        rangeEnd: window.endUtc
      })
      return {
        ...window,
        events: res.events
          .filter((e) => !e.allDay && e.objectId !== own && e.status !== 'CANCELLED')
          .slice(0, 12)
          .map((e) => ({
            summary: e.summary,
            startUtc: e.startUtc,
            endUtc: e.endUtc,
            clash: e.startUtc < r.endUtc && e.endUtc > r.startUtc
          }))
      }
    }
  })

  const send = (): void => {
    if (!range || busy) return
    setBusy(true)
    invoke('calendar:invitations:propose', {
      invitationId: inv.id,
      proposed: range,
      partstat: answer,
      ...(message.trim() ? { comment: message.trim() } : {}),
      ...(answerAs ? { answerAs } : {}),
      ...(calendarId !== null ? { calendarId } : {})
    })
      .then(() => {
        toast.info(t('otProposalToast', { name: organizer }))
        onDone()
      })
      .catch((error: unknown) => toast.error(t('icFailed', { reason: errorText(error) })))
      .finally(() => setBusy(false))
  }

  return (
    <div className="ot-propose" data-testid="propose-form">
      <div className="ot-propose-when">
        <label className="inv-sr" htmlFor={ids.day}>
          {t('icRowWhen')}
        </label>
        <DateField
          id={ids.day}
          className="paper-input"
          label={t('icRowWhen')}
          value={day}
          onChange={setDay}
        />
        <label className="inv-sr" htmlFor={ids.from}>
          {t('cvFromTime')}
        </label>
        <input
          id={ids.from}
          type="text"
          inputMode="numeric"
          className="paper-input ot-time"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <span aria-hidden="true">–</span>
        <label className="inv-sr" htmlFor={ids.to}>
          {t('cvToTime')}
        </label>
        <input
          id={ids.to}
          type="text"
          inputMode="numeric"
          className="paper-input ot-time"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
      </div>
      {range && strip.data && (
        <DayStrip
          inv={{ day: strip.data, startUtc: range.startUtc, endUtc: range.endUtc, summary: null }}
          was={
            inv.startUtc !== null && inv.endUtc !== null ? { startUtc: start0, endUtc: end0 } : null
          }
        />
      )}
      <div className="inv-comment">
        <label htmlFor={ids.message}>{t('otMessageTo', { name: first })}</label>
        <textarea
          id={ids.message}
          rows={2}
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </div>
      <div className="inv-comment">
        <label htmlFor={ids.answer}>{t('otUntilDecides', { name: first })}</label>
        <select
          id={ids.answer}
          className="paper-input ot-answer-select"
          value={answer}
          onChange={(e) => setAnswer(e.target.value as RsvpPartstat)}
        >
          <option value="ACCEPTED">{t('icAccept')}</option>
          <option value="TENTATIVE">{t('icMaybe')}</option>
          <option value="DECLINED">{t('icDecline')}</option>
        </select>
      </div>
      <div className="inv-acts">
        <button
          type="button"
          className="inv-btn inv-btn-pri"
          disabled={busy || range === null || unchanged}
          onClick={send}
        >
          {t('otSendProposal')}
        </button>
        <button type="button" className="inv-link" onClick={onDone}>
          {t('otBack')}
        </button>
      </div>
      <div className="inv-tell">{t('otProposeNote', { name: first })}</div>
    </div>
  )
}
