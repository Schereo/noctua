import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { CalendarAttendee } from '@shared/calendar-types'
import type { GuestDelivery, RsvpPartstat } from '@shared/invitation-types'
import type { StringKey } from '@renderer/i18n/strings'
import { cleanIpcError, invoke } from '@renderer/lib/ipc'
import { useI18n, useT } from '@renderer/lib/i18n'
import { toast } from '@renderer/stores/toast'
import { invalidateCalendarData } from '@renderer/queries/calendar'
import {
  addAttendee,
  isValidAttendeeEmail,
  normEmail,
  removeAttendee,
  roleOf,
  setAttendeeRole,
  type AttendeeRole
} from './attendees'
import { Icon } from './invite/Icons'

// Attendees in the event editor. Organizer: list with autocomplete (address book + mail
// history via contacts:suggest), role required/optional and response status per attendee.
// Otherwise: read-only list and — if the event came from an invitation — my
// response buttons (same IPC as the invitation card in the mail).

const PARTSTAT_KEYS: Record<string, StringKey> = {
  ACCEPTED: 'cvPartAccepted',
  DECLINED: 'cvPartDeclined',
  TENTATIVE: 'cvPartTentative',
  'NEEDS-ACTION': 'cvPartNeeds',
  DELEGATED: 'cvPartDelegated'
}

function PartChip({
  partstat,
  isNew,
  failed
}: {
  partstat: string
  isNew: boolean
  /** The invitation did not reach this guest and they have not answered */
  failed: boolean
}): React.JSX.Element {
  const t = useT()
  const upper = partstat.toUpperCase()
  const key = PARTSTAT_KEYS[upper]
  if (failed && upper === 'NEEDS-ACTION')
    return <span className="mchip iv-chip-failed flex-none">{t('ivDelNotDelivered')}</span>
  if (isNew) return <span className="mchip iv-chip-new flex-none">{t('cvPartNew')}</span>
  return (
    <span
      className="mchip flex-none"
      style={{
        color:
          upper === 'DECLINED' ? 'var(--ac)' : upper === 'ACCEPTED' ? 'var(--ink)' : 'var(--muted)',
        border: upper === 'ACCEPTED' ? '1px solid var(--hairline)' : undefined
      }}
    >
      {key ? t(key) : partstat.toLowerCase()}
    </span>
  )
}

const deliveryFailed = (d: GuestDelivery | undefined): boolean =>
  d?.state === 'rejected' || d?.state === 'failed'

/** One line under the address: what happened to the invitation for this guest. */
function DeliveryLine({
  delivery,
  waiting
}: {
  delivery: GuestDelivery | undefined
  waiting: boolean
}): React.JSX.Element | null {
  const t = useT()
  const lang = useI18n((s) => s.lang)
  if (!delivery) {
    return waiting ? (
      <div className="iv-delivery">
        <Icon name="clock" />
        <span>{t('ivDelWaiting')}</span>
      </div>
    ) : null
  }
  const detail = [delivery.code, delivery.reason].filter(Boolean).join(', ') || '–'
  const when = new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(delivery.at)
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
  if (delivery.state === 'queued') {
    return (
      <div className="iv-delivery">
        <Icon name="clock" />
        <span>{t('ivDelWaiting')}</span>
      </div>
    )
  }
  if (delivery.channel === 'server') {
    return delivery.state === 'delivered' ? (
      <div className="iv-delivery">
        <Icon name="server" />
        <span>{t('ivDelServer')}</span>
      </div>
    ) : null
  }
  return delivery.state === 'sent' ? (
    <div className="iv-delivery" title={t('ivDelSentTip')}>
      <Icon name="check" />
      <span>{t('ivDelSent', { when })}</span>
    </div>
  ) : null
}

function Row({
  a,
  isNew,
  editable,
  delivery,
  waiting,
  onRole,
  onRemove
}: {
  a: CalendarAttendee
  isNew: boolean
  editable: boolean
  delivery: GuestDelivery | undefined
  waiting: boolean
  onRole: (role: AttendeeRole) => void
  onRemove: () => void
}): React.JSX.Element {
  const t = useT()
  const role = roleOf(a)
  return (
    <div className="iv-guest" data-testid="attendee-row">
      <div className="iv-guest-who" title={a.email}>
        <div className="iv-guest-name">{a.name || a.email}</div>
        {a.name && <div className="iv-guest-addr">{a.email}</div>}
      </div>
      <div className="iv-guest-tools">
        {editable && role !== 'OTHER' ? (
          <select
            className="paper-input flex-none"
            style={{ width: 'auto', padding: '0 2px', font: '500 var(--fs-xs) var(--mono)' }}
            aria-label={t('cvAttendeeRole', { addr: a.email })}
            value={role}
            onChange={(e) => onRole(e.target.value as AttendeeRole)}
          >
            <option value="REQ-PARTICIPANT">{t('cvRoleReq')}</option>
            <option value="OPT-PARTICIPANT">{t('cvRoleOpt')}</option>
          </select>
        ) : (
          <span className="mmeta flex-none">
            {role === 'OPT-PARTICIPANT'
              ? t('cvRoleOpt')
              : role === 'OTHER'
                ? t('cvRoleOther')
                : t('cvRoleReq')}
          </span>
        )}
        <PartChip partstat={a.partstat} isNew={isNew} failed={deliveryFailed(delivery)} />
        {editable && (
          <button
            type="button"
            className="iv-guest-remove"
            aria-label={t('cvAttendeeRemove', { addr: a.name || a.email })}
            title={t('cvAttendeeRemove', { addr: a.name || a.email })}
            onClick={onRemove}
          >
            ×
          </button>
        )}
      </div>
      {!isNew && <DeliveryLine delivery={delivery} waiting={waiting} />}
    </div>
  )
}

/** Input field with suggestions from address book and mail history (contacts:suggest). */
function AttendeeInput({
  onPick,
  taken
}: {
  onPick: (email: string, name: string | null) => void
  taken: ReadonlySet<string>
}): React.JSX.Element {
  const t = useT()
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  // Short debounce so not every keystroke triggers an IPC query
  useEffect(() => {
    const h = setTimeout(() => setQuery(text.trim()), 120)
    return () => clearTimeout(h)
  }, [text])

  const q = useQuery({
    queryKey: ['contacts:suggest', query],
    queryFn: () => invoke('contacts:suggest', { q: query, limit: 6 }),
    enabled: query.length >= 1,
    staleTime: 0,
    placeholderData: (prev) => prev
  })
  const suggestions = useMemo(
    () => (q.data?.contacts ?? []).filter((s) => !taken.has(normEmail(s.addr))),
    [q.data, taken]
  )

  const sig = `${query}\u0000${suggestions.length}`
  const [prevSig, setPrevSig] = useState(sig)
  if (prevSig !== sig) {
    setPrevSig(sig)
    setActive(0)
    setOpen(query.length >= 1 && suggestions.length > 0)
  }

  const commit = (email: string, name: string | null): void => {
    onPick(email, name)
    setText('')
    setQuery('')
    setOpen(false)
    inputRef.current?.focus()
  }

  return (
    <div className="relative" style={{ marginBottom: 6 }}>
      <input
        ref={inputRef}
        type="text"
        className="paper-input"
        placeholder={t('cvAttendeeAddPh')}
        aria-label={t('cvAttendeeAddPh')}
        value={text}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          // Don't lose a complete address when focus moves elsewhere
          if (isValidAttendeeEmail(text)) commit(text, null)
          else setOpen(false)
        }}
        onKeyDown={(e) => {
          if (open && e.key === 'ArrowDown') {
            e.preventDefault()
            setActive((i) => Math.min(i + 1, suggestions.length - 1))
          } else if (open && e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((i) => Math.max(i - 1, 0))
          } else if (e.key === 'Enter' || e.key === ',' || e.key === ';') {
            const pick = open ? suggestions[active] : undefined
            // Enter in the field must never submit the editor
            e.preventDefault()
            e.stopPropagation()
            if (pick) commit(pick.addr, pick.name)
            else if (isValidAttendeeEmail(text)) commit(text, null)
          } else if (e.key === 'Escape' && open) {
            e.preventDefault()
            e.stopPropagation()
            setOpen(false)
          }
        }}
      />
      {open && (
        <div
          className="suggest-pop anim-rise absolute left-0 z-50 mt-1 w-full overflow-hidden"
          role="listbox"
        >
          {suggestions.map((s, i) => (
            <button
              key={s.addr}
              type="button"
              role="option"
              aria-selected={i === active}
              // onMouseDown instead of onClick: fires before the input field's blur
              onMouseDown={(e) => {
                e.preventDefault()
                commit(s.addr, s.name)
              }}
              onMouseEnter={() => setActive(i)}
              className="flex w-full items-baseline gap-2 px-3 py-1.5 text-left"
              style={i === active ? { background: 'var(--highlight)' } : undefined}
            >
              {s.name ? (
                <>
                  <span className="truncate" style={{ font: '500 var(--fs-sm) var(--serif)' }}>
                    {s.name}
                  </span>
                  <span className="mmeta truncate">{s.addr}</span>
                </>
              ) : (
                <span className="truncate" style={{ font: '400 var(--fs-sm) var(--serif)' }}>
                  {s.addr}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function RsvpButtons({
  invitationId,
  current,
  onAnswered
}: {
  invitationId: number
  current: string | null
  onAnswered: (partstat: RsvpPartstat) => void
}): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const answer = (partstat: RsvpPartstat): void => {
    if (busy) return
    setBusy(true)
    invoke('calendar:invitations:respond', { invitationId, partstat })
      .then(() => {
        toast.info(t('cvRsvpSent'))
        invalidateCalendarData(queryClient)
        void queryClient.invalidateQueries({ queryKey: ['calendar', 'scheduling'] })
        onAnswered(partstat)
      })
      .catch((err: unknown) => {
        toast.error(
          t('cvRsvpFailed', {
            err: cleanIpcError(err instanceof Error ? err.message : String(err))
          })
        )
      })
      .finally(() => setBusy(false))
  }
  const opts: Array<[RsvpPartstat, StringKey]> = [
    ['ACCEPTED', 'cvRsvpYes'],
    ['TENTATIVE', 'cvRsvpMaybe'],
    ['DECLINED', 'cvRsvpNo']
  ]
  return (
    <div style={{ marginTop: 10 }}>
      <div className="mlabel" style={{ color: 'var(--muted)', marginBottom: 5 }}>
        {t('cvRsvpHead')}
      </div>
      <div className="flex gap-1.5" role="group" aria-label={t('cvRsvpHead')}>
        {opts.map(([p, key]) => (
          <button
            key={p}
            type="button"
            className="cal-scope-btn"
            style={{ flex: 1, textAlign: 'center' }}
            aria-pressed={current?.toUpperCase() === p}
            data-on={current?.toUpperCase() === p}
            disabled={busy}
            onClick={() => answer(p)}
          >
            {t(key)}
          </button>
        ))}
      </div>
    </div>
  )
}

export function AttendeesSection({
  attendees,
  baseline,
  organizer,
  mine,
  editable,
  onChange,
  invitation,
  myState,
  delivery,
  sendWaiting,
  onAnswered
}: {
  attendees: readonly CalendarAttendee[]
  /** Guests at open time: newly added ones show "new" instead of "pending" */
  baseline: readonly CalendarAttendee[]
  organizer: { email: string; name: string | null } | null
  mine: ReadonlySet<string>
  editable: boolean
  onChange: (list: CalendarAttendee[]) => void
  invitation: { id: number } | null
  /** My current response (PARTSTAT) */
  myState: string | null
  /** How each guest was reached, for an event that was sent already */
  delivery: readonly GuestDelivery[]
  /** Invitations still wait for the calendar to sync */
  sendWaiting: boolean
  onAnswered: (partstat: RsvpPartstat) => void
}): React.JSX.Element {
  const t = useT()
  const known = new Set(baseline.map((a) => normEmail(a.email)))
  const taken = useMemo(() => {
    const s = new Set(attendees.map((a) => normEmail(a.email)))
    for (const m of mine) s.add(m)
    return s
  }, [attendees, mine])
  const byGuest = useMemo(() => new Map(delivery.map((d) => [d.email, d])), [delivery])
  const organizerAtt = organizer
    ? attendees.find((a) => normEmail(a.email) === normEmail(organizer.email))
    : undefined
  const isMe = organizer !== null && mine.has(normEmail(organizer.email))
  const guests = attendees.filter((a) => a !== organizerAtt)
  const accepted = guests.filter((a) => a.partstat.toUpperCase() === 'ACCEPTED').length
  const failed = guests.filter((a) => deliveryFailed(byGuest.get(normEmail(a.email)))).length
  const count = [
    guests.length > 0 ? String(guests.length) : null,
    accepted > 0 ? t('ivAcceptedN', { n: accepted }) : null,
    failed > 0 ? t('ivDelSummary', { n: failed }) : null
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <section style={{ marginTop: 14 }} aria-label={t('ivGuests')}>
      <div className="flex items-baseline gap-2" style={{ marginBottom: 5 }}>
        <span className="mlabel" style={{ color: 'var(--muted)' }}>
          {t('ivGuests')}
        </span>
        <span className="iv-field-hint ml-auto">{count}</span>
      </div>
      {editable && (
        <AttendeeInput
          onPick={(email, name) => onChange(addAttendee(attendees, email, name, mine))}
          taken={taken}
        />
      )}
      {guests.length > 0 && (
        <div>
          {guests.map((a) => (
            <Row
              key={normEmail(a.email)}
              a={a}
              isNew={!known.has(normEmail(a.email))}
              editable={editable}
              delivery={byGuest.get(normEmail(a.email))}
              waiting={sendWaiting}
              onRole={(role) => onChange(setAttendeeRole(attendees, a.email, role))}
              onRemove={() => onChange(removeAttendee(attendees, a.email))}
            />
          ))}
        </div>
      )}
      {organizer && (
        <div className="iv-organizer-line">
          {isMe
            ? t('ivOrganizerYou', { addr: organizer.email })
            : `${t('cvOrganizer')}: ${organizer.name ? `${organizer.name} (${organizer.email})` : organizer.email}`}
        </div>
      )}
      {!editable && (
        <div className="mmeta" style={{ marginTop: 5, color: 'var(--faint)' }}>
          {t('cvOrganizerOnly')}
        </div>
      )}
      {!editable && invitation && (
        <RsvpButtons invitationId={invitation.id} current={myState} onAnswered={onAnswered} />
      )}
    </section>
  )
}
