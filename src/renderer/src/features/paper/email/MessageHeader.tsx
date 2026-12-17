import type { MessageDetail } from '@shared/types'
import { useI18n, useT, messageTime } from '@renderer/lib/i18n'
import { formatFullDate } from '@renderer/lib/format'
import { Icon } from '@renderer/components/frame/Icon'
import { avatarHue, avatarInitial, recipientLine } from './message-header'

/**
 * Header of one message: who wrote it, to whom, and when, readable at a
 * glance. Technical headers open with Details.
 */
export function MessageHeader({
  message,
  detailsOpen,
  detailsId,
  onToggleDetails
}: {
  message: MessageDetail
  detailsOpen: boolean
  detailsId: string
  onToggleDetails: () => void
}): React.JSX.Element {
  const t = useT()
  const lang = useI18n((s) => s.lang)
  const name = message.fromName?.trim() || message.fromAddr || '?'
  const showAddress = Boolean(message.fromAddr) && name !== message.fromAddr
  return (
    <header className="msg-head">
      <span
        className="msg-head__avatar round"
        aria-hidden="true"
        style={{ '--avatar-hue': avatarHue(message.fromAddr ?? name) } as React.CSSProperties}
      >
        {avatarInitial(name)}
      </span>
      <div className="msg-head__who">
        <div className="msg-head__from">
          <span className="msg-head__name">{name}</span>{' '}
          {showAddress && <span className="msg-head__addr">{message.fromAddr}</span>}
        </div>
        {message.to.length > 0 && (
          <div className="msg-head__to">
            <span className="msg-head__label">{t('mailHeadTo')}</span> {recipientLine(message.to)}
          </div>
        )}
        {message.cc.length > 0 && (
          <div className="msg-head__to">
            <span className="msg-head__label">{t('mailHeadCc')}</span> {recipientLine(message.cc)}
          </div>
        )}
      </div>
      <div className="msg-head__end">
        <time
          className="msg-head__time"
          dateTime={message.date ? new Date(message.date).toISOString() : undefined}
          title={formatFullDate(message.date)}
        >
          {messageTime(lang, message.date)}
        </time>
        <button
          type="button"
          className="msg-head__details"
          aria-expanded={detailsOpen}
          aria-controls={detailsId}
          onClick={onToggleDetails}
        >
          {detailsOpen ? t('mailDetailsHide') : t('mailDetailsShow')}
          <Icon name="down" size={14} />
        </button>
      </div>
    </header>
  )
}
