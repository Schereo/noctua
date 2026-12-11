import { useId } from 'react'
import { useT } from '@renderer/lib/i18n'

// "Message to guests": travels with this one mail (body and COMMENT), never
// stored on the event.

export function GuestMessage({
  value,
  onChange,
  disabled
}: {
  value: string
  onChange: (value: string) => void
  disabled: boolean
}): React.JSX.Element {
  const t = useT()
  const helpId = useId()
  return (
    <label className="iv-field" style={{ marginTop: 14 }}>
      <span className="iv-field-label">
        <span>{t('ivMessage')}</span>
        <span className="iv-field-hint">{t('ivOptional')}</span>
      </span>
      <textarea
        className="paper-input iv-message"
        maxLength={2000}
        disabled={disabled}
        aria-describedby={helpId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <span id={helpId} className="iv-help">
        {t('ivMessageHelp')}
      </span>
    </label>
  )
}
