import { useEffect, useId, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { InvitationView } from '@shared/invitation-types'
import { invoke } from '@renderer/lib/ipc'
import { useI18n, useT } from '@renderer/lib/i18n'
import { invalidateCalendarData } from '@renderer/queries/calendar'
import { toast } from '@renderer/stores/toast'
import { Icon } from '@renderer/features/calendar/invite/Icons'
import { proposedWhen } from '@renderer/features/calendar/invite/tracking-text'
import { DayStrip } from './DayStrip'
import { CardNote, StateLine } from './DetailRows'
import { useSecondsLeft } from './useSecondsLeft'

/**
 * A guest's proposal for another time, on an event the user organizes
 * (COUNTER). Nothing changes until the user chooses: accepting moves the
 * event and sends the update to every guest, keeping tells the guest alone.
 * Either is held for ten seconds with Undo, like an answer. A proposal that
 * is not from that guest, or for an older version, has no buttons.
 */

type Counter = NonNullable<InvitationView['counter']>

function openEvent(inv: InvitationView): void {
  if (!inv.localEvent) return
  window.dispatchEvent(
    new CustomEvent('calendar:openEvent', {
      detail: { objectId: inv.localEvent.objectId, recurrenceId: inv.localEvent.recurrenceId }
    })
  )
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : ''
}

export function ProposalCard({
  inv,
  counter
}: {
  inv: InvitationView
  counter: Counter
}): React.JSX.Element {
  const t = useT()
  const lang = useI18n((s) => s.lang)
  const queryClient = useQueryClient()
  const titleId = useId()
  const messageId = useId()
  const [busy, setBusy] = useState(false)
  const [keeping, setKeeping] = useState(false)
  const [message, setMessage] = useState('')
  const toastId = useRef<number | null>(null)
  const pending = inv.pending
  const secondsLeft = useSecondsLeft(pending?.sendsAt ?? null)
  const name = counter.proposer.name || counter.proposer.email
  const first = name.split(/\s+/)[0] || name
  const proposed =
    inv.startUtc !== null && inv.endUtc !== null
      ? proposedWhen(inv.startUtc, inv.endUtc, lang)
      : null
  const current = counter.current
    ? proposedWhen(counter.current.startUtc, counter.current.endUtc, lang)
    : null
  const date = (ms: number | null): string =>
    ms === null
      ? ''
      : new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', {
          dateStyle: 'medium',
          timeStyle: 'short'
        }).format(ms)

  const refresh = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['invitations'] })
    void queryClient.invalidateQueries({ queryKey: ['calendar', 'scheduling'] })
    invalidateCalendarData(queryClient)
  }

  // When the undo window is over, main has carried the decision out
  const sendsAt = pending?.sendsAt ?? null
  useEffect(() => {
    if (sendsAt === null) return
    const id = window.setTimeout(refresh, Math.max(0, sendsAt - Date.now()) + 400)
    return () => window.clearTimeout(id)
    // refresh only invalidates queries
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sendsAt])

  const run = async (action: () => Promise<unknown>): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      await action()
    } catch (error) {
      toast.error(t('icFailed', { reason: errorText(error) }))
    } finally {
      setBusy(false)
      refresh()
    }
  }

  const undo = (): void => {
    if (toastId.current !== null) toast.dismiss(toastId.current)
    toastId.current = null
    void run(() => invoke('calendar:invitations:undo', { invitationId: inv.id }))
  }

  const sendNow = (): void => {
    if (toastId.current !== null) toast.dismiss(toastId.current)
    toastId.current = null
    void run(() => invoke('calendar:invitations:sendNow', { invitationId: inv.id }))
  }

  const decide = (accept: boolean): void => {
    const comment = accept ? '' : message.trim()
    void run(async () => {
      const held = await invoke('calendar:invitations:answer', {
        invitationId: inv.id,
        partstat: accept ? 'ACCEPTED' : 'DECLINED',
        ...(comment ? { comment } : {})
      })
      setKeeping(false)
      const title = inv.summary ?? t('icUntitled')
      toastId.current = toast.countdown({
        until: held.sendsAt,
        textFor: (s) => (accept ? t('otToastAccept', { title, s }) : t('otToastKeep', { name, s })),
        doneText: t('icToastDone'),
        action: { label: t('icUndo'), run: undo }
      })
    })
  }

  const head =
    counter.status === 'accepted'
      ? t('otPropAcceptedHead', { name })
      : counter.status === 'kept'
        ? t('otPropKeptHead')
        : keeping
          ? t('otPropKeepHead')
          : counter.status === 'open'
            ? t('otPropFrom', { name })
            : t('otPropFromPast', { name })
  const open = counter.status === 'open'
  const showTimes =
    counter.status !== 'untrusted' && counter.status !== 'outdated' && counter.status !== 'series'

  return (
    <section
      className="inv"
      aria-labelledby={titleId}
      data-testid="proposal-card"
      data-kind="proposal"
      data-status={counter.status}
    >
      <header className="inv-top">
        <div className="inv-heading">
          <div className="ot-kicker">{head}</div>
          <h3 id={titleId} className="inv-title">
            {inv.summary ?? t('icUntitled')}
          </h3>
        </div>
      </header>

      {showTimes && !keeping && (
        <dl className="inv-rows">
          <dt>{t('icRowWhen')}</dt>
          <dd>
            {counter.status === 'kept' ? (
              <b>{current}</b>
            ) : (
              <>
                <ins>
                  <span className="inv-sr">{t('otTimeProposed')} </span>
                  <b>{proposed}</b>
                </ins>
                {current && counter.status === 'open' && (
                  <>
                    <br />
                    <del>
                      <span className="inv-sr">{t('otTimeNow')} </span>
                      {current}
                    </del>
                  </>
                )}
              </>
            )}
          </dd>
        </dl>
      )}

      {counter.comment && open && !keeping && (
        <div className="ot-card-quote">
          <Icon name="comment" />
          <q>{counter.comment}</q>
        </div>
      )}

      {open && !pending && !keeping && inv.day && <DayStrip inv={inv} was={counter.current} />}

      {counter.status === 'untrusted' && <CardNote warn>{t('otPropUntrusted')}</CardNote>}
      {counter.status === 'series' && <CardNote warn>{t('otPropSeries', { name })}</CardNote>}
      {counter.status === 'outdated' && (
        <CardNote
          action={
            inv.localEvent && (
              <button type="button" className="inv-link" onClick={() => openEvent(inv)}>
                {t('icOpenInCalendar')}
              </button>
            )
          }
        >
          {t('otPropOutdated', { time: current ?? '–' })}
        </CardNote>
      )}

      {open && keeping && (
        <>
          <div className="inv-comment">
            <label htmlFor={messageId}>{t('otPropMessageTo', { name: first })}</label>
            <textarea
              id={messageId}
              rows={3}
              maxLength={2000}
              autoFocus
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
          <div className="inv-acts">
            <button
              type="button"
              className="inv-btn inv-btn-pri"
              disabled={busy}
              onClick={() => decide(false)}
            >
              {t('otPropKeepTell', { name: first })}
            </button>
            <button type="button" className="inv-link" onClick={() => setKeeping(false)}>
              {t('otBack')}
            </button>
          </div>
        </>
      )}

      {open && !pending && !keeping && (
        <>
          <div className="inv-acts">
            <button
              type="button"
              className="inv-btn inv-btn-pri"
              disabled={busy}
              onClick={() => decide(true)}
            >
              {t('otPropAccept')}
            </button>
            <button
              type="button"
              className="inv-btn"
              disabled={busy}
              onClick={() => setKeeping(true)}
            >
              {t('otPropKeep')}
            </button>
            {inv.localEvent && (
              <button type="button" className="inv-link" onClick={() => openEvent(inv)}>
                {t('icOpenInCalendar')}
              </button>
            )}
          </div>
          <div className="inv-tell">
            {t('otPropDecideNote', { n: counter.guestCount, name: first })}
          </div>
        </>
      )}

      {pending && (
        <StateLine
          icon="clock"
          actions={
            <>
              <button type="button" className="inv-link" disabled={busy} onClick={undo}>
                {t('icUndo')}
              </button>
              <button type="button" className="inv-link" disabled={busy} onClick={sendNow}>
                {t('icSendNow')}
              </button>
            </>
          }
        >
          {pending.partstat === 'ACCEPTED'
            ? t('otPropHeldAccept', { time: proposed ?? '', n: counter.guestCount, s: secondsLeft })
            : t('otPropHeldKeep', { name: first, s: secondsLeft })}
        </StateLine>
      )}
      {inv.answerError && !pending && (
        <CardNote warn>{t('icAnswerFailed', { reason: inv.answerError })}</CardNote>
      )}

      {counter.status === 'accepted' && (
        <StateLine
          icon="check"
          actions={
            inv.localEvent && (
              <button type="button" className="inv-link" onClick={() => openEvent(inv)}>
                {t('icOpenInCalendar')}
              </button>
            )
          }
        >
          {t('otPropAcceptedNote', { date: date(counter.decidedAt) })}
        </StateLine>
      )}
      {counter.status === 'kept' && (
        <StateLine icon="check">
          {t('otPropKeptNote', { name: first, date: date(counter.decidedAt) })}
        </StateLine>
      )}
    </section>
  )
}
