import { useId, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { InvitationView, RsvpPartstat } from '@shared/invitation-types'
import { invoke } from '@renderer/lib/ipc'
import { useI18n, useT } from '@renderer/lib/i18n'
import { invalidateCalendarData } from '@renderer/queries/calendar'
import { toast } from '@renderer/stores/toast'
import { Icon } from '@renderer/features/calendar/invite/Icons'
import { formatInvitationWhen } from '@renderer/features/paper/invitation-format'
import { CardNote } from './DetailRows'
import { organizerName } from './card-text'

/**
 * The organizer keeps the time the user proposed another one for
 * (DECLINECOUNTER). The buttons answer the newest invitation for the event,
 * held for ten seconds like any answer. A message that does not come from the
 * organizer of the event in the calendar has no buttons.
 */

const TOAST_KEYS = {
  ACCEPTED: 'icToastAccepted',
  TENTATIVE: 'icToastMaybe',
  DECLINED: 'icToastDeclined'
} as const

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : ''
}

export function KeptCard({
  inv,
  kept
}: {
  inv: InvitationView
  kept: NonNullable<InvitationView['kept']>
}): React.JSX.Element {
  const t = useT()
  const lang = useI18n((s) => s.lang)
  const queryClient = useQueryClient()
  const titleId = useId()
  const [busy, setBusy] = useState(false)
  const toastId = useRef<number | null>(null)
  const organizer = organizerName(inv, t)
  const target = kept.invitationId
  const when = formatInvitationWhen(inv, lang)

  const refresh = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['invitations'] })
    invalidateCalendarData(queryClient)
  }

  const answer = (partstat: RsvpPartstat): void => {
    if (busy || target === null) return
    setBusy(true)
    invoke('calendar:invitations:answer', { invitationId: target, partstat })
      .then((held) => {
        const title = inv.summary ?? t('icUntitled')
        toastId.current = toast.countdown({
          until: held.sendsAt,
          textFor: (s) => t(TOAST_KEYS[partstat], { title, organizer, s }),
          doneText: t('icToastDone'),
          action: {
            label: t('icUndo'),
            run: () => {
              if (toastId.current !== null) toast.dismiss(toastId.current)
              void invoke('calendar:invitations:undo', { invitationId: target }).finally(refresh)
            }
          }
        })
      })
      .catch((error: unknown) => toast.error(t('icFailed', { reason: errorText(error) })))
      .finally(() => {
        setBusy(false)
        refresh()
      })
  }

  return (
    <section className="inv" aria-labelledby={titleId} data-testid="kept-card" data-kind="kept">
      <header className="inv-top">
        <div className="inv-heading">
          <div className="ot-kicker">{t('otKeepsHead', { name: organizer })}</div>
          <h3 id={titleId} className="inv-title">
            {inv.summary ?? t('icUntitled')}
          </h3>
          {when && <div className="inv-sub">{when}</div>}
        </div>
      </header>
      {kept.comment && (
        <div className="ot-card-quote">
          <Icon name="comment" />
          <q>{kept.comment}</q>
        </div>
      )}
      {!kept.trusted && <CardNote warn>{t('otKeepsUntrusted')}</CardNote>}
      {kept.trusted && target === null && <CardNote>{t('otKeepsNoInvitation')}</CardNote>}
      {kept.trusted && target !== null && (
        <>
          <div className="inv-acts">
            {(
              [
                ['ACCEPTED', 'icAccept'],
                ['TENTATIVE', 'icMaybe'],
                ['DECLINED', 'icDecline']
              ] as const
            ).map(([partstat, key]) => (
              <button
                key={partstat}
                type="button"
                className="inv-btn inv-answer"
                aria-pressed={kept.myPartstat === partstat}
                disabled={busy}
                onClick={() => answer(partstat)}
              >
                {t(key)}
              </button>
            ))}
          </div>
          <div className="inv-tell">{t('otKeepsNote')}</div>
        </>
      )}
    </section>
  )
}
