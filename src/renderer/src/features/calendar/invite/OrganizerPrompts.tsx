import { useEffect, useId, useRef, useState } from 'react'
import { useT } from '@renderer/lib/i18n'
import { AttendeeInput } from '../AttendeesSection'
import { trapKeys } from './trap-keys'
import { guestWords } from './preview-text'

// Footer prompts of the organizer tools, in place of the editor's buttons like
// the other footer prompts: remind guests who have not answered, and send the
// event as information to people who are not guests.

function MessageField({
  label,
  value,
  onChange
}: {
  label: string
  value: string
  onChange: (value: string) => void
}): React.JSX.Element {
  const t = useT()
  return (
    <label className="iv-field">
      <span className="iv-field-label">
        <span>{label}</span>
        <span className="iv-field-hint">{t('ivOptional')}</span>
      </span>
      <textarea
        className="paper-input iv-message"
        data-size="small"
        maxLength={2000}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

export function RemindPrompt({
  emails,
  names,
  busy,
  onSend,
  onCancel
}: {
  emails: readonly string[]
  names: ReadonlyMap<string, string>
  busy: boolean
  onSend: (message: string | null) => void
  onCancel: () => void
}): React.JSX.Element {
  const t = useT()
  const titleId = useId()
  const bodyId = useId()
  const sendRef = useRef<HTMLButtonElement>(null)
  const [message, setMessage] = useState('')
  useEffect(() => sendRef.current?.focus(), [])
  const who = guestWords(emails, names, t)
  return (
    <div
      className="iv-prompt"
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onKeyDown={(e) => trapKeys(e.currentTarget, onCancel, e)}
      data-testid="remind-prompt"
    >
      <div id={titleId} className="iv-prompt-title">
        {emails.length <= 2
          ? t('otRemindTitle1', { who })
          : t('otRemindTitle', { n: emails.length })}
      </div>
      <div id={bodyId} className="iv-prompt-body">
        {t(emails.length === 1 ? 'otRemindBody1' : 'otRemindBody', { who })}
      </div>
      <MessageField label={t('ivMessage')} value={message} onChange={setMessage} />
      <div className="iv-prompt-actions">
        <button
          ref={sendRef}
          type="button"
          className="ink-btn"
          disabled={busy}
          onClick={() => onSend(message.trim() || null)}
        >
          {t('otRemindSend')}
        </button>
        <button type="button" className="text-btn" onClick={onCancel}>
          {t('cancel')}
        </button>
      </div>
    </div>
  )
}

export function PublishPrompt({
  guests,
  busy,
  onSend,
  onCancel
}: {
  /** Guests and the user's own addresses: they are not offered as recipients */
  guests: ReadonlySet<string>
  busy: boolean
  onSend: (to: string[], message: string | null) => void
  onCancel: () => void
}): React.JSX.Element {
  const t = useT()
  const titleId = useId()
  const bodyId = useId()
  const [to, setTo] = useState<string[]>([])
  const [message, setMessage] = useState('')
  const taken = new Set([...guests, ...to])
  return (
    <div
      className="iv-prompt"
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onKeyDown={(e) => trapKeys(e.currentTarget, onCancel, e)}
      data-testid="publish-prompt"
    >
      <div id={titleId} className="iv-prompt-title">
        {t('otInfoTitle')}
      </div>
      <div id={bodyId} className="iv-prompt-body">
        {t('otInfoBody')}
      </div>
      <div className="iv-field">
        <span className="iv-field-label">
          <span>{t('otInfoTo')}</span>
        </span>
        {to.length > 0 && (
          <div className="ot-chips">
            {to.map((addr) => (
              <span key={addr} className="ot-addr-chip">
                {addr}
                <button
                  type="button"
                  aria-label={t('otInfoRemove', { addr })}
                  onClick={() => setTo(to.filter((a) => a !== addr))}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
        <AttendeeInput
          onPick={(email) => {
            const addr = email.trim().toLowerCase()
            if (!taken.has(addr) && to.length < 50) setTo([...to, addr])
          }}
          taken={taken}
          placeholder={t('otInfoToPh')}
          autoFocus
        />
      </div>
      <MessageField label={t('otInfoMessage')} value={message} onChange={setMessage} />
      <div className="iv-prompt-actions">
        <button
          type="button"
          className="ink-btn"
          disabled={busy || to.length === 0}
          onClick={() => onSend(to, message.trim() || null)}
        >
          {t('otInfoSend')}
        </button>
        <button type="button" className="text-btn" onClick={onCancel}>
          {t('cancel')}
        </button>
      </div>
    </div>
  )
}
