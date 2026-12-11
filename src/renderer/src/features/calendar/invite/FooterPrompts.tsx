import { useEffect, useId, useRef, useState } from 'react'
import type { CalendarEditScope } from '@shared/calendar-types'
import type { DetailField } from '@shared/send-preview'
import { useT } from '@renderer/lib/i18n'
import { fieldWords, guestWords } from './preview-text'

// Prompts that take the place of the editor's footer buttons, like ScopeChoice:
// "Tell the guests about this change?" and "Delete and cancel?". The editor
// body stays visible above them.

/** Key handler for a panel: Tab stays inside it, Esc calls `onEscape`. */
function trapKeys(panel: HTMLElement | null, onEscape: () => void, e: React.KeyboardEvent): void {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    onEscape()
    return
  }
  if (e.key !== 'Tab' || !panel) return
  const items = [...panel.querySelectorAll<HTMLElement>('button:not(:disabled), textarea, a[href]')]
  if (items.length === 0) return
  const first = items[0]
  const last = items[items.length - 1]
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}

export function SendUpdatePrompt({
  fields,
  guests,
  names,
  busy,
  onSend,
  onSilent,
  onCancel,
  onSettings
}: {
  fields: readonly DetailField[]
  guests: readonly string[]
  names: ReadonlyMap<string, string>
  busy: boolean
  onSend: () => void
  onSilent: () => void
  onCancel: () => void
  onSettings: () => void
}): React.JSX.Element {
  const t = useT()
  const titleId = useId()
  const bodyId = useId()
  const sendRef = useRef<HTMLButtonElement>(null)
  useEffect(() => sendRef.current?.focus(), [])
  return (
    <div
      className="iv-prompt"
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onKeyDown={(e) => trapKeys(e.currentTarget, onCancel, e)}
      data-testid="send-update-prompt"
    >
      <div id={titleId} className="iv-prompt-title">
        {t('ivAskTitle')}
      </div>
      <div id={bodyId} className="iv-prompt-body">
        {t(guests.length === 1 ? 'ivAskBody1' : 'ivAskBody', {
          fields: fieldWords(fields, t, true),
          who: guestWords(guests, names, t)
        })}
      </div>
      <div className="iv-prompt-actions">
        <button ref={sendRef} type="button" className="ink-btn" disabled={busy} onClick={onSend}>
          {t('ivAskSend')}
        </button>
        <button type="button" className="cal-scope-btn" disabled={busy} onClick={onSilent}>
          {t('ivSaveSilent')}
        </button>
        <button type="button" className="text-btn" onClick={onCancel}>
          {t('cancel')}
        </button>
      </div>
      <div className="iv-prompt-foot">
        {t('ivAskFoot')}{' '}
        <button type="button" className="iv-link" onClick={onSettings}>
          {t('ivAskSettings')}
        </button>
      </div>
    </div>
  )
}

const CANCEL_TITLES = {
  all: 'ivCancelTitle',
  this: 'ivCancelTitleThis',
  following: 'ivCancelTitleFollowing'
} as const

export function CancelPrompt({
  guests,
  names,
  scope,
  serverSends,
  busy,
  onNotify,
  onSilent,
  onKeep
}: {
  guests: readonly string[]
  names: ReadonlyMap<string, string>
  scope: CalendarEditScope
  /** The calendar server sends the cancellation: no message, no "without notifying" */
  serverSends: boolean
  busy: boolean
  onNotify: (message: string | null) => void
  onSilent: () => void
  onKeep: () => void
}): React.JSX.Element {
  const t = useT()
  const titleId = useId()
  const bodyId = useId()
  const keepRef = useRef<HTMLButtonElement>(null)
  const [message, setMessage] = useState('')
  useEffect(() => keepRef.current?.focus(), [])
  const who = guestWords(guests, names, t)
  return (
    <div
      className="iv-prompt"
      data-tone="danger"
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onKeyDown={(e) => trapKeys(e.currentTarget, onKeep, e)}
      data-testid="cancel-prompt"
    >
      <div id={titleId} className="iv-prompt-title">
        {t(CANCEL_TITLES[scope], { who })}
      </div>
      <div id={bodyId} className="iv-prompt-body">
        {serverSends
          ? t('ivCancelServer')
          : t(guests.length === 1 ? 'ivCancelBody1' : 'ivCancelBody', { who })}
      </div>
      {!serverSends && (
        <label className="iv-field">
          <span className="iv-field-label">
            <span>{t('ivMessage')}</span>
            <span className="iv-field-hint">{t('ivOptional')}</span>
          </span>
          <textarea
            className="paper-input iv-message"
            data-size="small"
            maxLength={2000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </label>
      )}
      <div className="iv-prompt-actions">
        <button
          type="button"
          className="ink-btn iv-danger-btn"
          disabled={busy}
          onClick={() => onNotify(serverSends ? null : message.trim() || null)}
        >
          {t(serverSends ? 'ivCancelDelete' : 'ivCancelNotify')}
        </button>
        {!serverSends && (
          <button type="button" className="cal-scope-btn" disabled={busy} onClick={onSilent}>
            {t('ivCancelSilent')}
          </button>
        )}
        <button ref={keepRef} type="button" className="text-btn" onClick={onKeep}>
          {t('ivCancelKeep')}
        </button>
      </div>
    </div>
  )
}
