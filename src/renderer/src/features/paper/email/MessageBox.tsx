import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { MessageDetail } from '@shared/types'
import { invoke } from '@renderer/lib/ipc'
import { useT } from '@renderer/lib/i18n'
import { MailFrame } from '@renderer/components/MailFrame'
import { splitHtmlQuote, splitTextQuote } from '@renderer/lib/quotes'
import { MessageAttachments } from '@renderer/features/paper/MessageAttachments'
import { InvitationCards } from '@renderer/features/paper/invitation/InvitationCard'
import { MailSecurityBanner } from '@renderer/features/paper/MailSecurityBanner'
import { EncryptionStatus } from '@renderer/features/paper/EncryptionStatus'
import { EventSuggestionCards } from '@renderer/features/paper/EventSuggestionCard'
import { MessageHeaderDetailsPanel } from './MessageHeaderDetailsPanel'
import { MessageHeader } from './MessageHeader'

/** MailFrame with cid inline images (lazy) and real image unblocking. */
function InlineMailFrame({
  message,
  html
}: {
  message: MessageDetail
  html: string
}): React.JSX.Element {
  const needsCid = html.includes('cid:')
  const inline = useQuery({
    queryKey: ['inlineImages', message.id],
    queryFn: () => invoke('messages:inlineImages', { messageId: message.id }),
    enabled: needsCid,
    staleTime: Infinity
  })
  return (
    <MailFrame
      html={html}
      fromAddr={message.fromAddr}
      inlineImages={inline.data?.images ?? {}}
      remoteImagesAllowed={message.remoteImagesAllowed}
    />
  )
}

/** One message of the open thread: header, content, collapsible quote. No box around it. */
export function MessageBox({
  message,
  latest
}: {
  message: MessageDetail
  latest: boolean
}): React.JSX.Element {
  const t = useT()
  const [showQuote, setShowQuote] = useState(false)
  const [showDetails, setShowDetails] = useState(false)
  const details = useQuery({
    queryKey: ['messageDetails', message.id],
    queryFn: () => invoke('messages:details', { messageId: message.id }),
    enabled: showDetails,
    staleTime: (query) => (query.state.data?.technicalAvailable ? Infinity : 30_000),
    retry: false
  })
  const parts = message.bodyHtml
    ? splitHtmlQuote(message.bodyHtml)
    : splitTextQuote(message.bodyText ?? '')
  const hasQuote = parts.quoted !== null

  return (
    <article className="message" data-latest={latest}>
      <MessageHeader
        message={message}
        detailsOpen={showDetails}
        detailsId={`message-details-${message.id}`}
        onToggleDetails={() => setShowDetails((open) => !open)}
      />
      <div id={`message-details-${message.id}`} hidden={!showDetails}>
        {showDetails && (
          <MessageHeaderDetailsPanel
            message={message}
            details={details.data}
            loading={details.isLoading}
          />
        )}
      </div>
      <div className="message__body">
        <EncryptionStatus security={message.security} />
        <MailSecurityBanner messageId={message.id} />
        <InvitationCards messageId={message.id} />
        <EventSuggestionCards messageId={message.id} />
        {message.bodyHtml ? (
          <InlineMailFrame message={message} html={parts.visible} />
        ) : (
          (parts.visible || '').split('\n\n').map((para, i) => (
            <div
              key={i}
              style={{
                font: '400 var(--fs-base)/1.7 var(--font-reading)',
                color: 'var(--body-text)',
                marginTop: 10
              }}
            >
              {para}
            </div>
          ))
        )}
        <MessageAttachments
          attachments={message.attachments}
          hasAttachments={message.hasAttachments}
          bodyState={message.bodyState}
        />
        {hasQuote && (
          <div style={{ marginTop: 10 }}>
            <button
              type="button"
              onClick={() => setShowQuote((v) => !v)}
              className="text-btn"
              style={{ borderBottom: '1px solid var(--hairline)' }}
            >
              ↳ {showQuote ? t('quoteHide') : t('quoteShow')}
            </button>
            {showQuote &&
              (message.bodyHtml ? (
                <div style={{ marginTop: 8, opacity: 0.75 }}>
                  <InlineMailFrame message={message} html={parts.quoted!} />
                </div>
              ) : (
                <pre
                  style={{
                    margin: '8px 0 0',
                    whiteSpace: 'pre-wrap',
                    font: '400 var(--fs-sm)/1.6 var(--serif)',
                    color: 'var(--muted)'
                  }}
                >
                  {parts.quoted}
                </pre>
              ))}
          </div>
        )}
      </div>
    </article>
  )
}
