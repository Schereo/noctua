import { useState } from 'react'
import type { InvitationView } from '@shared/invitation-types'
import { invoke } from '@renderer/lib/ipc'
import { useI18n, useT } from '@renderer/lib/i18n'
import { Icon } from '@renderer/features/calendar/invite/Icons'
import { formatInvitationWhen } from '@renderer/features/paper/invitation-format'

const GUESTS_SHOWN = 3
const NOTES_SHOWN = 400

/** A boxed remark on the card; `warn` for what the user should not overlook. */
export function CardNote({
  children,
  warn,
  action
}: {
  children: React.ReactNode
  warn?: boolean
  action?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className={`inv-note${warn ? ' inv-note-warn' : ''}`}>
      <Icon name={warn ? 'warning' : 'info'} />
      <span className="inv-note-text">{children}</span>
      {action}
    </div>
  )
}

/** A line at the card's foot: where the answer stands, with its actions. */
export function StateLine({
  icon,
  children,
  actions
}: {
  icon: 'check' | 'clock' | 'info'
  children: React.ReactNode
  actions?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="inv-state">
      <Icon name={icon} />
      <span className="inv-state-text">{children}</span>
      {actions}
    </div>
  )
}

/** Old value struck through, new value marked; both announced as "was" and "now". */
function Changed({
  old,
  now,
  marker
}: {
  old: string | null
  now: string
  marker: string
}): React.JSX.Element {
  const t = useT()
  return (
    <>
      {old && (
        <>
          <del>
            <span className="inv-sr">{t('icWas')} </span>
            {old}
          </del>
          <br />
        </>
      )}
      <ins>
        <span className="inv-sr">{t('icNow')} </span>
        {now}
      </ins>
      <span className="inv-chg">{marker}</span>
    </>
  )
}

function JoinRow({ inv }: { inv: InvitationView }): React.JSX.Element | null {
  const t = useT()
  const link = inv.conference
  if (!link) return null
  const marker = inv.changes.includes('conference') ? (
    <span className="inv-chg">{t('icNewLink')}</span>
  ) : null
  if (link.provider === null) {
    // Marked as the meeting, but not on a known service: text only
    return (
      <>
        <dt>{t('icRowLink')}</dt>
        <dd>
          <span className="inv-addr">{link.url}</span>
          {marker}
          <div className="inv-hint">{t('icJoinUnknown')}</div>
        </dd>
      </>
    )
  }
  return (
    <>
      <dt>{t('icRowJoin')}</dt>
      <dd>
        <button
          type="button"
          className="inv-btn inv-join"
          onClick={() => void invoke('app:openExternal', { url: link.url })}
        >
          <Icon name="camera" />
          {link.provider ? t('icJoinProvider', { provider: link.provider }) : t('icJoinPlain')}
        </button>
        {marker}
        <div className="inv-addr">{link.url}</div>
        {link.fromText && <div className="inv-hint">{t('icJoinFromText')}</div>}
      </dd>
    </>
  )
}

export function DetailRows({
  inv,
  when,
  repeats
}: {
  inv: InvitationView
  when: string
  repeats: string | null
}): React.JSX.Element {
  const t = useT()
  const lang = useI18n((s) => s.lang)
  const [allGuests, setAllGuests] = useState(false)
  const [allNotes, setAllNotes] = useState(false)
  const changed = (field: InvitationView['changes'][number]): boolean => inv.changes.includes(field)
  const previous = inv.previous
  const guests = inv.method === 'REPLY' ? [] : inv.attendees
  const shown = allGuests ? guests : guests.slice(0, GUESTS_SHOWN)
  const hidden = inv.attendeeCount - shown.length
  const notes = inv.description ?? ''

  return (
    <dl className="inv-rows">
      {when && (
        <>
          <dt>{t('icRowWhen')}</dt>
          <dd>
            {changed('time') && previous ? (
              <Changed
                old={
                  previous.allDay
                    ? null
                    : formatInvitationWhen({ ...previous, startDay: null, endDay: null }, lang)
                }
                now={when}
                marker={t('icChanged')}
              />
            ) : (
              <b>{when}</b>
            )}
            {repeats && (
              <span className="inv-quiet">
                {' · '}
                {repeats}
                {changed('repeat') && <span className="inv-chg">{t('icChanged')}</span>}
              </span>
            )}
          </dd>
        </>
      )}
      {(inv.location || (changed('location') && previous?.location)) && (
        <>
          <dt>{t('icRowWhere')}</dt>
          <dd>
            {changed('location') ? (
              <Changed
                old={previous?.location ?? null}
                now={inv.location ?? '—'}
                marker={t('icChanged')}
              />
            ) : (
              inv.location
            )}
          </dd>
        </>
      )}
      <JoinRow inv={inv} />
      {guests.length > 0 && (
        <>
          <dt>{t('icRowGuests')}</dt>
          <dd>
            {inv.attendeeCount}
            <span className="inv-quiet">
              {' · '}
              {shown.map((a) => a.name ?? a.email).join(', ')}
            </span>{' '}
            {!allGuests && hidden > 0 && guests.length > GUESTS_SHOWN && (
              <button type="button" className="inv-link" onClick={() => setAllGuests(true)}>
                {t('icGuestsMore', { n: hidden })}
              </button>
            )}
            {allGuests && guests.length > GUESTS_SHOWN && (
              <>
                {inv.attendeeCount > guests.length && (
                  <span className="inv-quiet">
                    {t('icGuestsMore', { n: inv.attendeeCount - guests.length })}{' '}
                  </span>
                )}
                <button type="button" className="inv-link" onClick={() => setAllGuests(false)}>
                  {t('icGuestsFewer')}
                </button>
              </>
            )}
          </dd>
        </>
      )}
      {notes && (
        <>
          <dt>{t('icRowNotes')}</dt>
          <dd className="inv-notes">
            {allNotes || notes.length <= NOTES_SHOWN ? notes : `${notes.slice(0, NOTES_SHOWN)}…`}
            {changed('description') && <span className="inv-chg">{t('icChanged')}</span>}
            {notes.length > NOTES_SHOWN && (
              <>
                {' '}
                <button type="button" className="inv-link" onClick={() => setAllNotes((v) => !v)}>
                  {t(allNotes ? 'icNotesLess' : 'icNotesAll')}
                </button>
              </>
            )}
          </dd>
        </>
      )}
    </dl>
  )
}
