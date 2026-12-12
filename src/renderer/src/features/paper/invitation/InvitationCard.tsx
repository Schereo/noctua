import { useEffect, useId, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { InvitationView } from '@shared/invitation-types'
import { invoke } from '@renderer/lib/ipc'
import { useI18n, useT } from '@renderer/lib/i18n'
import { invalidateCalendarData, useCalendars } from '@renderer/queries/calendar'
import { useCalendar } from '@renderer/stores/calendar'
import { usePaper } from '@renderer/stores/paper'
import { toast } from '@renderer/stores/toast'
import { formatInvitationWhen, recurrenceSummary } from '@renderer/features/paper/invitation-format'
import { AnswerBar } from './AnswerBar'
import { WeekStrip } from './WeekStrip'
import {
  cardKind,
  changeWords,
  givenAnswer,
  headerLine,
  KIND_KEYS,
  answerAsText,
  meetingDay,
  NO_OPTIONS,
  organizerName,
  type Answer,
  type AnswerOptions,
  type Translate
} from './card-text'
import { DayStrip } from './DayStrip'
import { KeptCard } from './KeptCard'
import { ProposalCard } from './ProposalCard'
import { ProposeForm } from './ProposeForm'
import { proposedWhen } from '@renderer/features/calendar/invite/tracking-text'
import { CardNote, DetailRows, StateLine } from './DetailRows'
import { useSecondsLeft } from './useSecondsLeft'

/**
 * Invitation card (iMIP) above the mail text. Content comes from the mail and
 * is untrusted: everything is set as plain text, links are not clickable
 * (only a Join button for a known meeting service opens one), and nothing
 * reaches the calendar or the organizer without a click.
 */

const HELD_KEYS = {
  ACCEPTED: 'icHeldAccepted',
  TENTATIVE: 'icHeldMaybe',
  DECLINED: 'icHeldDeclined'
} as const
const TOAST_KEYS = {
  ACCEPTED: 'icToastAccepted',
  TENTATIVE: 'icToastMaybe',
  DECLINED: 'icToastDeclined'
} as const
const YOU_KEYS = {
  ACCEPTED: 'icYouAccepted',
  TENTATIVE: 'icYouMaybe',
  DECLINED: 'icYouDeclined'
} as const
const REPLY_KEYS = {
  ACCEPTED: 'icReplyAccepted',
  TENTATIVE: 'icReplyMaybe',
  DECLINED: 'icReplyDeclined'
} as const

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : ''
}

function openEvent(inv: InvitationView): void {
  if (!inv.localEvent) return
  window.dispatchEvent(
    new CustomEvent('calendar:openEvent', {
      detail: { objectId: inv.localEvent.objectId, recurrenceId: inv.localEvent.recurrenceId }
    })
  )
}

/** "{organizer} gets your answer. Accept or Maybe puts it in {calendar}." */
function tellLine(
  inv: InvitationView,
  organizer: string,
  calendarName: string | null,
  options: AnswerOptions,
  t: Translate
): string {
  const who = inv.serverHandlesReply
    ? t('icTellServer', { organizer })
    : options.silent
      ? t('icTellSilent', { organizer })
      : t('icTell', { organizer })
  const parts = [who]
  if (inv.localEvent) parts.push(t('icTellStays', { calendar: inv.localEvent.calendarName }))
  else if (calendarName)
    parts.push(
      t(
        inv.calendarRemembered && options.calendarId === null
          ? 'icTellCalendarRemembered'
          : 'icTellCalendar',
        { calendar: calendarName }
      )
    )
  if (inv.rrule && inv.recurrenceId === null) parts.push(t('icTellSeries'))
  return parts.join(' ')
}

function Card({ inv }: { inv: InvitationView }): React.JSX.Element {
  const t = useT()
  const lang = useI18n((s) => s.lang)
  const queryClient = useQueryClient()
  const titleId = useId()
  const [busy, setBusy] = useState(false)
  const [options, setOptions] = useState<AnswerOptions>(NO_OPTIONS)
  const [changing, setChanging] = useState(false)
  // "Propose a new time": the form takes the place of the answer row
  const [proposing, setProposing] = useState(false)
  // Where the focus goes after the card changes shape: Undo after an answer,
  // the answer buttons after Undo or Change answer
  const [focus, setFocus] = useState<'undo' | 'bar' | null>(null)
  const toastId = useRef<number | null>(null)

  const organizer = organizerName(inv, t)
  const kind = cardKind(inv)
  const given = givenAnswer(inv)
  const pending = inv.pending
  const secondsLeft = useSecondsLeft(pending?.sendsAt ?? null)
  const actionable = inv.method === 'REQUEST' && !inv.outdated
  const showBar = actionable && !pending && !proposing && (!given || changing)

  const calendars = useCalendars(actionable)
  const eventCalendars = (calendars.data ?? []).filter((c) => c.components.includes('VEVENT'))
  const chosenCalendar = options.calendarId ?? inv.suggestedCalendarId
  const calendarName = eventCalendars.find((c) => c.id === chosenCalendar)?.displayName ?? null
  const answerAsNote = answerAsText(inv, options, t)
  const noCalendar =
    actionable &&
    !inv.localEvent &&
    calendars.data !== undefined &&
    inv.suggestedCalendarId === null

  const refresh = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['invitations'] })
    void queryClient.invalidateQueries({ queryKey: ['calendar', 'declined'] })
    invalidateCalendarData(queryClient)
  }

  // When the undo window is over, main has carried the answer out: show it
  const sendsAt = pending?.sendsAt ?? null
  useEffect(() => {
    if (sendsAt === null) return
    const id = window.setTimeout(
      () => {
        void queryClient.invalidateQueries({ queryKey: ['invitations'] })
        void queryClient.invalidateQueries({ queryKey: ['calendar', 'declined'] })
        invalidateCalendarData(queryClient)
      },
      Math.max(0, sendsAt - Date.now()) + 400
    )
    return () => window.clearTimeout(id)
  }, [sendsAt, queryClient])

  const run = async (action: () => Promise<unknown>): Promise<boolean> => {
    if (busy) return false
    setBusy(true)
    try {
      await action()
      return true
    } catch (error) {
      toast.error(t('icFailed', { reason: errorText(error) }))
      return false
    } finally {
      setBusy(false)
      refresh()
    }
  }

  const undo = (): void => {
    if (toastId.current !== null) toast.dismiss(toastId.current)
    toastId.current = null
    setFocus('bar')
    void run(() => invoke('calendar:invitations:undo', { invitationId: inv.id }))
  }

  const sendNow = (): void => {
    if (toastId.current !== null) toast.dismiss(toastId.current)
    toastId.current = null
    void run(() => invoke('calendar:invitations:sendNow', { invitationId: inv.id }))
  }

  const answer = (partstat: Answer): void => {
    const silent = options.silent && !inv.serverHandlesReply
    const comment = options.commentOpen ? options.comment.trim() : ''
    void run(async () => {
      const held = await invoke('calendar:invitations:answer', {
        invitationId: inv.id,
        partstat,
        ...(comment ? { comment } : {}),
        ...(chosenCalendar !== null && !inv.localEvent ? { calendarId: chosenCalendar } : {}),
        ...(silent ? { silent: true } : {}),
        ...(options.occurrence ? { occurrence: options.occurrence } : {}),
        ...(options.answerAs ? { answerAs: options.answerAs } : {})
      })
      setChanging(false)
      setOptions((o) => ({ ...o, occurrence: null }))
      setFocus('undo')
      const title = inv.summary ?? t('icUntitled')
      toastId.current = toast.countdown({
        until: held.sendsAt,
        textFor: (s) => t(silent ? 'icToastSilent' : TOAST_KEYS[partstat], { title, organizer, s }),
        doneText: t('icToastDone'),
        action: { label: t('icUndo'), run: undo }
      })
    })
  }

  const retryReply = (): void => {
    if (!given) return
    void run(() =>
      invoke('calendar:invitations:respond', { invitationId: inv.id, partstat: given })
    )
  }

  const removeCanceled = (): void => {
    void run(() => invoke('calendar:invitations:removeCancelled', { invitationId: inv.id }))
  }

  const clock = (ms: number): string =>
    new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', {
      hour: '2-digit',
      minute: '2-digit'
    }).format(ms)

  /** "You accepted · in Work · Jonas was told at 09:12" */
  const answeredText = (partstat: Answer): string => {
    const parts: string[] = [t(YOU_KEYS[partstat])]
    if (partstat === 'DECLINED') parts.push(t('icMovedToDeclined'))
    else if (inv.localEvent) {
      const where = t('icInCalendar', { calendar: inv.localEvent.calendarName })
      parts.push(partstat === 'TENTATIVE' ? `${where}, ${t('icShownTentative')}` : where)
    }
    if (inv.respondedSilent) parts.push(t('icNotTold', { organizer }))
    else if (inv.serverHandlesReply) parts.push(t('icToldByServer', { organizer }))
    else if (inv.replyQueued) parts.push(t('icReplyWaiting', { organizer }))
    else if (inv.respondedAt !== null && !inv.replyError)
      parts.push(t('icToldAt', { organizer, time: clock(inv.respondedAt) }))
    return parts.join(' · ')
  }

  const when = formatInvitationWhen(inv, lang)
  const repeats = recurrenceSummary(inv.rrule, lang)
  const struck = inv.method === 'CANCEL' || inv.outdated
  const applied = inv.autoApplied && inv.changes.length > 0

  return (
    <section
      className={`inv${struck ? ' inv-struck' : ''}`}
      aria-labelledby={titleId}
      data-testid="invitation-card"
      data-kind={kind}
    >
      <header className="inv-top">
        <div className="inv-heading">
          <h3 id={titleId} className="inv-title">
            {inv.summary ?? t('icUntitled')}
          </h3>
          <div className="inv-sub">{headerLine(inv, t)}</div>
        </div>
        <span
          className={`inv-kind${given || kind === 'canceled' ? ' inv-kind-fill' : ''}${
            kind === 'update' ? ' inv-kind-accent' : ''
          }`}
        >
          {t(KIND_KEYS[kind])}
        </span>
      </header>

      <DetailRows inv={inv} when={when} repeats={repeats} />

      {actionable &&
        !pending &&
        (showBar || inv.needsNewAnswer) &&
        (inv.week ? <WeekStrip inv={inv} /> : <DayStrip inv={inv} />)}

      {!inv.timeZoneKnown && <CardNote warn>{t('icZoneUnknown')}</CardNote>}
      {inv.senderMismatch && <CardNote warn>{t('icMismatch', { organizer })}</CardNote>}
      {inv.seriesMissing && actionable && (
        <CardNote>{t('icSeriesMissing', { organizer })}</CardNote>
      )}
      {inv.needsNewAnswer && actionable && (
        <CardNote>
          {t(inv.autoApplied ? 'icTimeChanged' : 'icTimeChangedAsk', { organizer })}
        </CardNote>
      )}
      {inv.outdated && inv.method === 'REQUEST' && (
        <CardNote
          action={
            inv.newer ? (
              <button
                type="button"
                className="inv-link"
                onClick={() => usePaper.getState().setSelThreadKey(inv.newer!.threadKey)}
              >
                {t('icGoToNewer')}
              </button>
            ) : undefined
          }
        >
          {inv.newer?.receivedAt
            ? t('icOutdated', {
                date: new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', {
                  dateStyle: 'long'
                }).format(inv.newer.receivedAt)
              })
            : t('icOutdatedPlain')}
        </CardNote>
      )}
      {inv.occurrenceAnswers.length > 0 && !pending && (
        <CardNote>
          {t('icOtherAnswers')}{' '}
          {inv.occurrenceAnswers
            .map((o) => `${meetingDay(o.recurrenceId, lang)}: ${t(HELD_KEYS[o.partstat])}`)
            .join(' · ')}
        </CardNote>
      )}
      {inv.answerError && !pending && (
        <CardNote warn>{t('icAnswerFailed', { reason: inv.answerError })}</CardNote>
      )}
      {inv.replyError && given && !pending && (
        <CardNote
          warn
          action={
            <button type="button" className="inv-link" disabled={busy} onClick={retryReply}>
              {t('icTryAgain')}
            </button>
          }
        >
          {inv.replyError.reason || inv.replyError.code
            ? t(inv.replyError.rejected ? 'icReplyFailed' : 'icReplyNotSent', {
                organizer,
                reason: [inv.replyError.code, inv.replyError.reason].filter(Boolean).join(' ')
              })
            : t('icReplyFailedNoReason', { organizer })}
        </CardNote>
      )}
      {noCalendar && <CardNote warn>{t('icNoCalendar')}</CardNote>}
      {inv.myProposal && !proposing && !pending && (
        <StateLine icon="clock">
          <b>
            {t('otProposedLabel', {
              time: proposedWhen(inv.myProposal.startUtc, inv.myProposal.endUtc, lang)
            })}
          </b>
          {' · '}
          {t('otProposalSent', {
            name: organizer,
            date: new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', {
              dateStyle: 'medium',
              timeStyle: 'short'
            }).format(inv.myProposal.at)
          })}
        </StateLine>
      )}

      {proposing && (
        <ProposeForm
          inv={inv}
          organizer={organizer}
          answerAs={options.answerAs}
          calendarId={chosenCalendar !== null && !inv.localEvent ? chosenCalendar : null}
          onDone={() => {
            setProposing(false)
            refresh()
          }}
        />
      )}

      {pending && (
        <StateLine
          icon="clock"
          actions={
            <>
              <button
                type="button"
                className="inv-link"
                autoFocus={focus === 'undo'}
                disabled={busy}
                onClick={undo}
              >
                {t('icUndo')}
              </button>
              <button type="button" className="inv-link" disabled={busy} onClick={sendNow}>
                {t('icSendNow')}
              </button>
            </>
          }
        >
          <b>{t(HELD_KEYS[pending.partstat])}</b>
          {pending.occurrence &&
            ` · ${t('icOnlyDate', { date: meetingDay(pending.occurrence, lang) })}`}
          {' · '}
          {t(options.silent || inv.serverHandlesReply ? 'icHeldApplies' : 'icHeldGoes', {
            s: secondsLeft
          })}
        </StateLine>
      )}

      {showBar && (
        <>
          <AnswerBar
            inv={inv}
            organizer={organizer}
            calendars={eventCalendars}
            options={options}
            onOptions={setOptions}
            onAnswer={answer}
            onOpenEvent={inv.localEvent ? () => openEvent(inv) : null}
            onPropose={inv.canPropose ? () => setProposing(true) : null}
            busy={busy}
            focusFirst={focus === 'bar'}
          />
          {options.occurrence && (
            <CardNote
              action={
                <button
                  type="button"
                  className="inv-link"
                  onClick={() => setOptions({ ...options, occurrence: null })}
                >
                  {t('icWholeSeries')}
                </button>
              }
            >
              {t('icOnlyNote', { date: meetingDay(options.occurrence, lang) })}
            </CardNote>
          )}
          {answerAsNote && <CardNote>{answerAsNote}</CardNote>}
          <div className="inv-tell">
            {tellLine(inv, organizer, calendarName, options, t)}
            {changing && (
              <>
                {' '}
                <button type="button" className="inv-link" onClick={() => setChanging(false)}>
                  {t('icKeepAnswer')}
                </button>
              </>
            )}
          </div>
        </>
      )}

      {actionable && given && !pending && !changing && !proposing && (
        <StateLine
          icon="check"
          actions={
            <>
              {given === 'DECLINED'
                ? inv.declinedId !== null && (
                    <button
                      type="button"
                      className="inv-link"
                      onClick={() => useCalendar.getState().openDeclined()}
                    >
                      {t('icShowDeclined')}
                    </button>
                  )
                : inv.localEvent && (
                    <button type="button" className="inv-link" onClick={() => openEvent(inv)}>
                      {t('icOpenInCalendar')}
                    </button>
                  )}
              <button
                type="button"
                className="inv-link"
                onClick={() => {
                  setChanging(true)
                  setFocus('bar')
                }}
              >
                {t('icChangeAnswer')}
              </button>
              {inv.canPropose && (
                <button type="button" className="inv-link" onClick={() => setProposing(true)}>
                  {t('otPropose')}
                </button>
              )}
            </>
          }
        >
          {applied
            ? t('icNoNewAnswer', { what: changeWords(inv.changes, t, true) })
            : answeredText(given)}
        </StateLine>
      )}

      {inv.method === 'CANCEL' && !inv.outdated && (
        <StateLine
          icon="info"
          actions={
            inv.localEvent &&
            inv.state !== 'removed' && (
              <button type="button" className="inv-btn" disabled={busy} onClick={removeCanceled}>
                {t('icCanceledRemove')}
              </button>
            )
          }
        >
          {inv.state === 'removed'
            ? t('icCanceledRemoved')
            : inv.localEvent
              ? t('icCanceledStill', { calendar: inv.localEvent.calendarName })
              : t('icCanceledNotThere')}
        </StateLine>
      )}

      {inv.method === 'REPLY' && inv.reply && (
        <StateLine
          icon={inv.state === 'reply-applied' ? 'check' : 'info'}
          actions={
            inv.localEvent && (
              <button type="button" className="inv-link" onClick={() => openEvent(inv)}>
                {t('icOpenInCalendar')}
              </button>
            )
          }
        >
          <b>
            {inv.reply.partstat in REPLY_KEYS
              ? t(REPLY_KEYS[inv.reply.partstat as Answer], {
                  name: inv.reply.name ?? inv.reply.email
                })
              : (inv.reply.name ?? inv.reply.email)}
          </b>
          {' · '}
          {t(inv.state === 'reply-applied' ? 'icReplyApplied' : 'icReplyIgnored')}
        </StateLine>
      )}
    </section>
  )
}

/** Mount point in the mail view: renders nothing as long as the mail has no invitation. */
export function InvitationCards({ messageId }: { messageId: number }): React.JSX.Element | null {
  const q = useQuery({
    queryKey: ['invitations', messageId],
    queryFn: () => invoke('calendar:invitations:get', { messageId }),
    staleTime: 10_000,
    retry: false
  })
  const list = q.data?.invitations ?? []
  if (list.length === 0) return null
  return (
    <div className="inv-list">
      {list.map((inv) =>
        inv.method === 'COUNTER' && inv.counter ? (
          <ProposalCard key={inv.id} inv={inv} counter={inv.counter} />
        ) : inv.method === 'DECLINECOUNTER' && inv.kept ? (
          <KeptCard key={inv.id} inv={inv} kept={inv.kept} />
        ) : (
          <Card key={inv.id} inv={inv} />
        )
      )}
    </div>
  )
}
