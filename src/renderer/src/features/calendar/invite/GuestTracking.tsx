import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { CalendarAttendee } from '@shared/calendar-types'
import { cleanIpcError, invoke } from '@renderer/lib/ipc'
import { useI18n, useT } from '@renderer/lib/i18n'
import { usePaper } from '@renderer/stores/paper'
import { toast } from '@renderer/stores/toast'
import { Icon } from './Icons'
import { useNow } from '../useNow'
import {
  daysWithoutAnswer,
  deliveryFailed,
  proposedWhen,
  remindable,
  shortWhen,
  tallyOf,
  type Proposal,
  type Tracking
} from './tracking-text'

// "Who answered" in the event editor's Guests section, for an event the user
// organizes: a tally of the answers, per guest how the invitation went, when
// they answered and what they wrote, a proposal for another time, and the
// actions that send the invitation again. Main decides what may be sent; this
// only draws and asks.

function errorText(err: unknown): string {
  return cleanIpcError(err instanceof Error ? err.message : String(err))
}

/** Bar and words: "4 · 1 accepted · 1 maybe · 1 no reply · 1 not delivered". */
export function GuestTally({
  guests,
  tracking
}: {
  guests: readonly CalendarAttendee[]
  tracking: Tracking
}): React.JSX.Element | null {
  const t = useT()
  if (guests.length === 0) return null
  const n = tallyOf(guests, tracking.delivery)
  const parts: Array<[number, string, string]> = [
    [n.accepted, t('otTallyAccepted', { n: n.accepted }), 'ok'],
    [n.maybe, t('otTallyMaybe', { n: n.maybe }), 'maybe'],
    [n.declined, t('otTallyDeclined', { n: n.declined }), 'no'],
    [n.open, t('otTallyOpen', { n: n.open }), 'open'],
    [n.failed, t('otTallyFailed', { n: n.failed }), 'failed']
  ]
  const shown = parts.filter(([count]) => count > 0)
  const words = shown.map(([, w]) => w).join(' · ')
  return (
    <div className="ot-tally" data-testid="guest-tally">
      <div className="ot-tally-bar" role="img" aria-label={words}>
        {shown.map(([count, , kind]) => (
          <span key={kind} data-kind={kind} style={{ flex: count }} />
        ))}
      </div>
      <div className="ot-tally-words">
        {guests.length} · {words}
      </div>
    </div>
  )
}

/** "Remind 2 guests who have not answered", or why it cannot be done now. */
export function RemindButton({
  guests,
  tracking,
  onRemind
}: {
  guests: readonly CalendarAttendee[]
  tracking: Tracking
  onRemind: (emails: string[]) => void
}): React.JSX.Element | null {
  const t = useT()
  const open = remindable(guests, tracking.delivery)
  if (open.length === 0) return null
  if (tracking.saveFirst) return <div className="ot-hint">{t('otSaveFirst')}</div>
  if (!tracking.canSend) return null
  return (
    <button
      type="button"
      className="cal-scope-btn ot-remind"
      onClick={() => onRemind(open)}
      data-testid="remind-guests"
    >
      <Icon name="bell" />
      {open.length === 1 ? t('otRemind1') : t('otRemindN', { n: open.length })}
    </button>
  )
}

/** One line under the address: what happened to the invitation for this guest. */
function DeliveryLine({
  guest,
  tracking
}: {
  guest: CalendarAttendee
  tracking: Tracking
}): React.JSX.Element | null {
  const t = useT()
  const lang = useI18n((s) => s.lang)
  const now = useNow()
  const email = guest.email.toLowerCase()
  const delivery = tracking.delivery.get(email)
  if (!delivery || delivery.state === 'queued') {
    return delivery || tracking.waiting ? (
      <div className="iv-delivery">
        <Icon name="clock" />
        <span>{t('ivDelWaiting')}</span>
      </div>
    ) : null
  }
  const detail = [delivery.code, delivery.reason].filter(Boolean).join(', ') || '–'
  if (deliveryFailed(delivery)) {
    return (
      <div className="iv-delivery" data-state="failed">
        <Icon name="warning" />
        <span>
          {delivery.channel === 'server'
            ? t('ivDelServerFailed', { detail })
            : t(delivery.state === 'rejected' ? 'ivDelRejected' : 'ivDelFailed', { detail })}
        </span>
      </div>
    )
  }
  const parts: string[] = []
  if (delivery.channel === 'server') {
    if (delivery.state === 'delivered') parts.push(t('ivDelServer'))
  } else if (delivery.state === 'sent') {
    parts.push(t('ivDelSent', { when: shortWhen(delivery.at, lang) }))
  }
  if (delivery.remindedAt !== null)
    parts.push(t('otReminded', { when: shortWhen(delivery.remindedAt, lang) }))
  const answer = tracking.answers.get(email)
  const answered = guest.partstat.toUpperCase() !== 'NEEDS-ACTION'
  if (answered && answer?.at) parts.push(t('otAnswered', { when: shortWhen(answer.at, lang) }))
  if (!answered && delivery.state === 'sent') {
    const days = daysWithoutAnswer(delivery.remindedAt ?? delivery.at, now)
    if (days !== null)
      parts.push(days === 1 ? t('otNoAnswerDay') : t('otNoAnswerDays', { n: days }))
  }
  if (parts.length === 0) return null
  return (
    <div
      className="iv-delivery"
      title={delivery.channel === 'mail' ? t('ivDelSentTip') : undefined}
    >
      <Icon name={delivery.channel === 'server' ? 'server' : 'check'} />
      <span>{parts.join(' · ')}</span>
    </div>
  )
}

/** Delivery, comment, proposal and actions under one guest row. */
export function GuestTrackingLines({
  guest,
  tracking,
  open
}: {
  guest: CalendarAttendee
  tracking: Tracking
  /** The row's actions are shown */
  open: boolean
}): React.JSX.Element {
  const t = useT()
  const lang = useI18n((s) => s.lang)
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const email = guest.email.toLowerCase()
  const answer = tracking.answers.get(email)
  const answered = guest.partstat.toUpperCase() !== 'NEEDS-ACTION'
  const proposal = tracking.proposals.get(email)
  const failed = deliveryFailed(tracking.delivery.get(email))
  const name = guest.name || guest.email

  const resend = (): void => {
    if (busy) return
    setBusy(true)
    invoke('calendar:guests:resend', { objectId: tracking.objectId, email })
      .then(() => {
        toast.info(t('otSentAgain', { who: name }))
        void queryClient.invalidateQueries({ queryKey: ['calendar', 'scheduling'] })
      })
      .catch((err: unknown) => toast.error(t('otFailed', { reason: errorText(err) })))
      .finally(() => setBusy(false))
  }

  const lookAtProposal = (p: Proposal): void => {
    usePaper.getState().setView('inbox')
    usePaper.getState().setSelThreadKey(p.threadKey)
  }

  return (
    <>
      <DeliveryLine guest={guest} tracking={tracking} />
      {answered && answer?.comment && (
        <div className="ot-quote">
          <Icon name="comment" />
          <q>{answer.comment}</q>
        </div>
      )}
      {proposal && (
        <>
          <div className="ot-proposal">
            <Icon name="swap" />
            <b>{proposedWhen(proposal.startUtc, proposal.endUtc, lang)}</b>
          </div>
          {proposal.comment && (
            <div className="ot-quote">
              <Icon name="comment" />
              <q>{proposal.comment}</q>
            </div>
          )}
          <div className="ot-actions">
            <button type="button" className="iv-link" onClick={() => lookAtProposal(proposal)}>
              {t('otLookAtProposal')}
            </button>
          </div>
        </>
      )}
      {open && tracking.canSend && (
        <div className="ot-actions" data-testid="guest-actions">
          <button type="button" className="iv-link" disabled={busy} onClick={resend}>
            {failed ? t('otSendAgainShort') : t('otSendAgain')}
          </button>
          <button
            type="button"
            className="iv-link"
            onClick={() =>
              void navigator.clipboard.writeText(guest.email).then(() => toast.info(t('otCopied')))
            }
          >
            {t('otCopyAddress')}
          </button>
        </div>
      )}
    </>
  )
}
