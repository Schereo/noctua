import type { SendPreview } from '@shared/send-preview'
import { useT } from '@renderer/lib/i18n'
import { Icon } from './Icons'
import { previewLine } from './preview-text'

// The line above the editor's buttons: who will be told what, before anything
// is sent. role="status" announces changes politely.

export function SendPreviewLine({
  preview,
  names,
  from,
  serverHost,
  existing,
  silent,
  canSilence,
  onSilent
}: {
  preview: SendPreview
  names: ReadonlyMap<string, string>
  from: string | null
  serverHost: string
  existing: boolean
  silent: boolean
  /** A mail would go out, so "Save without notifying" is offered */
  canSilence: boolean
  onSilent: (silent: boolean) => void
}): React.JSX.Element | null {
  const t = useT()
  const line = previewLine(preview, { names, from, serverHost, existing }, t)
  if (!line) return null
  return (
    <div className="iv-preview" data-icon={line.icon} data-testid="send-preview">
      <Icon name={line.icon} />
      <div className="iv-preview-text">
        <span role="status">{line.text}</span>{' '}
        {silent ? (
          <button type="button" className="iv-link" onClick={() => onSilent(false)}>
            {t('ivNotifyAfterAll')}
          </button>
        ) : (
          canSilence && (
            <button type="button" className="iv-link" onClick={() => onSilent(true)}>
              {t('ivSaveSilent')}
            </button>
          )
        )}
      </div>
    </div>
  )
}

/** Invitations leave unencrypted although the organization requires encryption. */
export function EncryptionNotice(): React.JSX.Element {
  const t = useT()
  return (
    <div className="iv-notice" role="note">
      <Icon name="lock-open" />
      <span>{t('ivEncNotice')}</span>
    </div>
  )
}
