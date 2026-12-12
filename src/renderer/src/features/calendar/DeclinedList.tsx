import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { DeclinedEvent } from '@shared/invitation-types'
import { invoke } from '@renderer/lib/ipc'
import { useI18n, useT } from '@renderer/lib/i18n'
import { invalidateCalendarData, useDeclined } from '@renderer/queries/calendar'
import { useCalendar } from '@renderer/stores/calendar'
import { toast } from '@renderer/stores/toast'
import { Icon } from '@renderer/features/calendar/invite/Icons'
import { formatInvitationWhen } from '@renderer/features/paper/invitation-format'

/**
 * The Declined list: events the user declined. They are gone from the
 * calendar and the server; this list keeps the invitation so an event can be
 * put back. It takes the place of the calendar grid.
 */

type RestoreAnswer = 'ACCEPTED' | 'TENTATIVE' | null

function RestoreMenu({
  organizer,
  onPick,
  onClose
}: {
  organizer: string
  onPick: (answer: RestoreAnswer) => void
  onClose: () => void
}): React.JSX.Element {
  const t = useT()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button')?.focus()
    const outside = (e: MouseEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener('mousedown', outside)
    return () => document.removeEventListener('mousedown', outside)
  }, [onClose])
  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
    const at = items.indexOf(document.activeElement as HTMLButtonElement)
    items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
  }
  const item = (answer: RestoreAnswer, label: string): React.JSX.Element => (
    <button type="button" role="menuitem" className="inv-menu-item" onClick={() => onPick(answer)}>
      {label}
    </button>
  )
  return (
    <div ref={ref} className="inv-menu" role="menu" onKeyDown={onKeyDown}>
      {item('ACCEPTED', t('dcRestoreAccept', { organizer }))}
      {item('TENTATIVE', t('dcRestoreMaybe', { organizer }))}
      {item(null, t('dcRestoreSilent'))}
    </div>
  )
}

function Row({
  event,
  busy,
  onRestore,
  onDelete
}: {
  event: DeclinedEvent
  busy: boolean
  onRestore: (answer: RestoreAnswer) => void
  onDelete: () => void
}): React.JSX.Element {
  const t = useT()
  const lang = useI18n((s) => s.lang)
  const [menu, setMenu] = useState(false)
  const restoreRef = useRef<HTMLButtonElement>(null)
  const organizer = event.organizer?.name?.trim() || event.organizer?.email || t('icSomeone')
  const day = new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', { dateStyle: 'medium' })
  return (
    <tr>
      <td className="dc-title">
        {event.summary ?? t('icUntitled')}
        {event.repeats && <span className="dc-chip">{t('dcSeries')}</span>}
      </td>
      <td>{formatInvitationWhen(event, lang)}</td>
      <td>{organizer}</td>
      <td>{day.format(event.declinedAt)}</td>
      <td className="dc-actions">
        <span className="inv-more">
          <button
            ref={restoreRef}
            type="button"
            className="inv-btn"
            aria-haspopup="menu"
            aria-expanded={menu}
            disabled={busy}
            onClick={() => setMenu((v) => !v)}
          >
            {t('dcRestore')}
            <Icon name="chevron" />
          </button>
          {menu && (
            <RestoreMenu
              organizer={organizer}
              onPick={(answer) => {
                setMenu(false)
                onRestore(answer)
              }}
              onClose={() => {
                setMenu(false)
                restoreRef.current?.focus()
              }}
            />
          )}
        </span>
        <button type="button" className="inv-link" disabled={busy} onClick={onDelete}>
          {t('dcDeleteNow')}
        </button>
      </td>
    </tr>
  )
}

export function DeclinedList(): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const closeDeclined = useCalendar((s) => s.closeDeclined)
  const declined = useDeclined()
  const events = declined.data ?? []
  const [busy, setBusy] = useState(false)
  const [confirmEmpty, setConfirmEmpty] = useState(false)

  const run = async (action: () => Promise<unknown>, done?: string): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      await action()
      if (done) toast.info(done)
    } catch (error) {
      toast.error(t('icFailed', { reason: error instanceof Error ? error.message : '' }))
    } finally {
      setBusy(false)
      void queryClient.invalidateQueries({ queryKey: ['calendar', 'declined'] })
      void queryClient.invalidateQueries({ queryKey: ['invitations'] })
      invalidateCalendarData(queryClient)
    }
  }

  return (
    <div className="dc" data-testid="declined-list">
      <div className="dc-head">
        <div className="dc-heading">
          <h2>{t('dcTitle')}</h2>
          <p>{t('dcExplain')}</p>
        </div>
        <button type="button" className="inv-link" onClick={closeDeclined}>
          {t('dcBack')}
        </button>
        {events.length > 0 &&
          (confirmEmpty ? (
            <span className="dc-confirm" role="group" aria-label={t('dcEmpty')}>
              {t('dcEmptyConfirm', { n: events.length })}
              <button
                type="button"
                className="inv-btn inv-btn-danger"
                autoFocus
                disabled={busy}
                onClick={() => {
                  setConfirmEmpty(false)
                  void run(() => invoke('calendar:declined:empty', {}))
                }}
              >
                {t('dcEmptyYes')}
              </button>
              <button type="button" className="inv-link" onClick={() => setConfirmEmpty(false)}>
                {t('dcCancel')}
              </button>
            </span>
          ) : (
            <button type="button" className="inv-btn" onClick={() => setConfirmEmpty(true)}>
              {t('dcEmpty')}
            </button>
          ))}
      </div>
      {events.length === 0 ? (
        <div className="dc-none">{declined.isSuccess ? t('dcEmptyList') : ''}</div>
      ) : (
        <div className="dc-scroll">
          <table className="dc-table">
            <thead>
              <tr>
                <th scope="col">{t('dcColEvent')}</th>
                <th scope="col">{t('dcColWhen')}</th>
                <th scope="col">{t('dcColOrganizer')}</th>
                <th scope="col">{t('dcColDeclined')}</th>
                <th scope="col">
                  <span className="inv-sr">{t('dcRestore')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <Row
                  key={event.id}
                  event={event}
                  busy={busy}
                  onRestore={(partstat) =>
                    void run(
                      () => invoke('calendar:declined:restore', { id: event.id, partstat }),
                      t('dcRestored')
                    )
                  }
                  onDelete={() =>
                    void run(() => invoke('calendar:declined:delete', { id: event.id }))
                  }
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
