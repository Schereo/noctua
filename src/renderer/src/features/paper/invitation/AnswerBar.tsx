import { useEffect, useId, useRef, useState } from 'react'
import type { CalendarSummary } from '@shared/calendar-types'
import type { InvitationView } from '@shared/invitation-types'
import { useI18n, useT } from '@renderer/lib/i18n'
import { Icon } from '@renderer/features/calendar/invite/Icons'
import { meetingDay, type Answer, type AnswerOptions } from './card-text'

interface MenuEntry {
  key: string
  label: string
  hint?: string
  role: 'menuitem' | 'menuitemcheckbox' | 'menuitemradio'
  checked?: boolean
  disabled?: boolean
  /** A rule above the entry */
  separated?: boolean
  /** A group title above the entry (first entry of a group) */
  heading?: string
  run: () => void
}

function MoreMenu({
  entries,
  onClose
}: {
  entries: MenuEntry[]
  onClose: () => void
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const first = ref.current?.querySelector<HTMLButtonElement>(
      'button:not([aria-disabled="true"])'
    )
    first?.focus()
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
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    const items = [
      ...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not([aria-disabled="true"])') ??
        [])
    ]
    if (items.length === 0) return
    const at = items.indexOf(document.activeElement as HTMLButtonElement)
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? items.length - 1
          : (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
    items[next].focus()
  }

  return (
    <div ref={ref} className="inv-menu" role="menu" onKeyDown={onKeyDown}>
      {entries.map((entry) => (
        <div key={entry.key} role="none">
          {entry.heading && (
            <div className="inv-menu-head" role="presentation">
              {entry.heading}
            </div>
          )}
          <button
            type="button"
            role={entry.role}
            className={`inv-menu-item${entry.separated ? ' inv-menu-sep' : ''}`}
            aria-checked={entry.role === 'menuitem' ? undefined : entry.checked === true}
            aria-disabled={entry.disabled ? true : undefined}
            onClick={() => {
              if (entry.disabled) return
              entry.run()
              onClose()
            }}
          >
            <span className="inv-menu-check" aria-hidden="true">
              {entry.checked ? <Icon name="check" /> : null}
            </span>
            <span>{entry.label}</span>
            {entry.hint && <small>{entry.hint}</small>}
          </button>
        </div>
      ))}
    </div>
  )
}

export function AnswerBar({
  inv,
  organizer,
  calendars,
  options,
  onOptions,
  onAnswer,
  onOpenEvent,
  onPropose,
  busy,
  focusFirst
}: {
  inv: InvitationView
  organizer: string
  /** Calendars that hold events, read-only ones included (shown greyed) */
  calendars: CalendarSummary[]
  options: AnswerOptions
  onOptions: (next: AnswerOptions) => void
  onAnswer: (answer: Answer) => void
  onOpenEvent: (() => void) | null
  /** "Propose a new time"; null where it cannot be done (see InvitationView.canPropose) */
  onPropose: (() => void) | null
  busy: boolean
  /** Put the focus on Accept when the bar appears (after Undo or Change answer) */
  focusFirst: boolean
}): React.JSX.Element {
  const t = useT()
  const lang = useI18n((s) => s.lang)
  const [menuOpen, setMenuOpen] = useState(false)
  const moreRef = useRef<HTMLButtonElement>(null)
  const firstRef = useRef<HTMLButtonElement>(null)
  const commentId = useId()

  useEffect(() => {
    if (focusFirst) firstRef.current?.focus()
  }, [focusFirst])

  const closeMenu = (): void => {
    setMenuOpen(false)
    moreRef.current?.focus()
  }

  const chosen = options.calendarId ?? inv.suggestedCalendarId
  const entries: MenuEntry[] = []
  if (!inv.serverHandlesReply) {
    entries.push({
      key: 'silent',
      label: t('icMenuSilent', { organizer }),
      role: 'menuitemcheckbox',
      checked: options.silent,
      run: () => onOptions({ ...options, silent: !options.silent })
    })
    entries.push({
      key: 'comment',
      label: t('icMenuComment'),
      role: 'menuitemcheckbox',
      checked: options.commentOpen,
      run: () => onOptions({ ...options, commentOpen: !options.commentOpen })
    })
  }
  // "Answer as": only the user's own addresses, and only when Noctua sends the answer
  const as = inv.answerAs
  if (as && as.choices.length > 1 && !inv.serverHandlesReply) {
    const current = options.answerAs ?? as.address
    as.choices.forEach((address, i) => {
      entries.push({
        key: `as-${address}`,
        label: address,
        heading: i === 0 ? t('icMenuAnswerAs') : undefined,
        role: 'menuitemradio',
        checked: address === current,
        run: () => onOptions({ ...options, answerAs: address === as.address ? null : address })
      })
    })
  }
  const pickCalendar = !inv.localEvent && calendars.length > 1
  if (pickCalendar) {
    calendars.forEach((cal, i) => {
      entries.push({
        key: `cal-${cal.id}`,
        heading: i === 0 ? t('icMenuPutIn') : undefined,
        label: cal.displayName,
        hint: cal.readOnly ? t('icMenuReadOnly') : undefined,
        role: 'menuitemradio',
        checked: cal.id === chosen,
        disabled: cal.readOnly,
        run: () => onOptions({ ...options, calendarId: cal.id })
      })
    })
  }
  if (inv.nextOccurrence) {
    const rid = inv.nextOccurrence.recurrenceId
    entries.push({
      key: 'only',
      label: t('icMenuOnly', { date: meetingDay(rid, lang) }),
      role: 'menuitemcheckbox',
      checked: options.occurrence === rid,
      separated: true,
      run: () => onOptions({ ...options, occurrence: options.occurrence === rid ? null : rid })
    })
  }
  if (onPropose)
    entries.push({
      key: 'propose',
      label: t('icMenuPropose'),
      role: 'menuitem',
      separated: true,
      run: onPropose
    })
  if (onOpenEvent)
    entries.push({ key: 'open', label: t('icOpenInCalendar'), role: 'menuitem', run: onOpenEvent })

  const button = (answer: Answer, label: string, first = false): React.JSX.Element => (
    <button
      ref={first ? firstRef : undefined}
      type="button"
      className="inv-btn inv-answer"
      disabled={busy}
      onClick={() => onAnswer(answer)}
    >
      {label}
    </button>
  )

  return (
    <>
      <div className="inv-acts">
        {button('ACCEPTED', t('icAccept'), true)}
        {button('TENTATIVE', t('icMaybe'))}
        {button('DECLINED', t('icDecline'))}
        <span className="inv-more">
          <button
            ref={moreRef}
            type="button"
            className="inv-btn inv-btn-ghost"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {t('icMore')}
            <Icon name="chevron" />
          </button>
          {menuOpen && <MoreMenu entries={entries} onClose={closeMenu} />}
        </span>
      </div>
      {options.commentOpen && !inv.serverHandlesReply && (
        <div className="inv-comment">
          <label htmlFor={commentId}>{t('icCommentLabel', { organizer })}</label>
          <textarea
            id={commentId}
            rows={2}
            maxLength={2000}
            value={options.comment}
            onChange={(e) => onOptions({ ...options, comment: e.target.value })}
          />
        </div>
      )}
    </>
  )
}
