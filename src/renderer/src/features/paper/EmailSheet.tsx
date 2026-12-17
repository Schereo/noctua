import { useCallback, useEffect, useMemo, useRef } from 'react'
import { foregroundPerf } from '@renderer/lib/foreground-perf'
import { probeRender } from '@renderer/lib/render-probe'
import { useThread, useThreads } from '@renderer/queries/threads'
import { useAccounts } from '@renderer/queries/accounts'
import { usePaper } from '@renderer/stores/paper'
import { SheetEmpty } from '@renderer/components/paper/SheetEmpty'
import { useI18n, useT } from '@renderer/lib/i18n'
import { OverrideMenu } from '@renderer/features/inbox/OverrideMenu'
import { useUiStore } from '@renderer/stores/ui'
import type { MailComposerHandle } from '@renderer/features/composer/MailComposerSurface'
import { MessageBox } from './email/MessageBox'
import { Icon } from '@renderer/components/frame/Icon'
import { ReplyComposerCard } from './email/ReplyComposerCard'
import { useReplyComposer } from './email/useReplyComposer'
import { useThreadActions } from './email/useThreadActions'

export function EmailSheet(): React.JSX.Element {
  // Perf measurement only: counts this sheet render for the synthetic foreground
  // harness (lib/render-probe.ts). A single boolean read, no-op for real users.
  probeRender('sheet')
  const t = useT()
  const lang = useI18n((s) => s.lang)
  const selThreadKey = usePaper((s) => s.selThreadKey)
  const filter = usePaper((s) => s.filter)
  const toastNow = usePaper((s) => s.toastNow)
  const mbox = usePaper((s) => s.mbox)
  const folderId = usePaper((s) => s.folderId)
  const overrideMenuOpen = useUiStore((s) => s.overrideMenuOpen)
  const threads = useThreads(filter, mbox, folderId)
  const accounts = useAccounts()
  const composerRef = useRef<MailComposerHandle>(null)
  const focusComposer = useCallback((): void => {
    requestAnimationFrame(() => composerRef.current?.focus())
  }, [])

  // Search/notifications can open threads outside the current list —
  // then do NOT fall back to the first list entry (wrong thread!),
  // but show the thread via its loaded messages.
  const found = threads.data?.find((th) => th.threadKey === selThreadKey)
  const listItem = found ?? (selThreadKey ? undefined : threads.data?.[0])
  const threadKey = selThreadKey ?? listItem?.threadKey ?? null
  const messages = useThread(threadKey)
  const msgStatus = messages.status
  const msgIsFetching = messages.isFetching
  const msgHasItems = (messages.data?.length ?? 0) > 0
  const threadOpenToken = foregroundPerf.activeThreadOpenId()

  useEffect(() => {
    return foregroundPerf.observeStartupThread({
      hasThreadKey: threadKey !== null,
      status: msgStatus,
      isFetching: msgIsFetching,
      hasMessages: msgHasItems,
      selThreadKey
    })
  }, [threadKey, msgStatus, msgIsFetching, msgHasItems, selThreadKey])

  useEffect(() => {
    return foregroundPerf.observeThreadOpen({
      threadKey,
      status: msgStatus,
      isFetching: msgIsFetching,
      hasMessages: msgHasItems
    })
  }, [threadKey, msgStatus, msgIsFetching, msgHasItems, selThreadKey, threadOpenToken])

  const accountId = listItem?.accountId ?? messages.data?.[0]?.accountId ?? null
  const account = accounts.data?.find((a) => a.id === accountId)
  // All own addresses (multiple accounts!) — they drop out of CC on ALL.
  const ownEmails = useMemo(() => (accounts.data ?? []).map((a) => a.email), [accounts.data])

  const reply = useReplyComposer({
    threadKey,
    mbox,
    account,
    accountId,
    ownEmails,
    messages: messages.data,
    onFocusComposer: focusComposer
  })

  const actions = useThreadActions({
    threadKey,
    selThreadKey,
    lang,
    listItem,
    messages: messages.data,
    threads: threads.data,
    composerActions: {
      finishListening: reply.finishListening,
      startDictation: reply.startDictation,
      sendDraft: reply.sendDraft,
      manualReply: reply.manualReply,
      replyAllReply: reply.replyAllReply,
      redraft: reply.redraft,
      focusOwlBar: reply.focusOwlBar,
      cancelTransient: reply.cancelTransient
    }
  })

  const lastMsg = messages.data?.[messages.data.length - 1]
  if (!listItem && !lastMsg) {
    return <SheetEmpty line={t('inboxZero')} sub={t('inboxZeroSub')} />
  }

  const newestFirst = [...(messages.data ?? [])].reverse()

  return (
    <div className="sheet-card email-sheet min-w-0 flex-1 overflow-y-auto">
      <h1 className="email-sheet__subject reading">
        {listItem?.subject ?? lastMsg?.subject ?? '—'}
      </h1>

      {/* Writing space (audit B1/B2): opens above the conversation while keeping it readable below */}
      {mbox === 'inbox' && reply.replyOpen && (
        <ReplyComposerCard ref={composerRef} reply={reply} account={account} toastNow={toastNow} />
      )}

      {reply.replyOpen && newestFirst.length > 0 && (
        <div className="reply-thread-label mlabel">{t('replyThreadBelow')}</div>
      )}

      {newestFirst.length > 0 && (
        <MessageBox key={newestFirst[0].id} message={newestFirst[0]} latest />
      )}

      {listItem?.suggestedTask && listItem.taskState === 'suggested' && (
        <div className="thread-note thread-note--owl">
          <Icon name="tasks" size={16} />
          <span className="thread-note__label">{t('owlFoundTask')}</span>
          <span className="thread-note__text">{listItem.suggestedTask.label}</span>
          {listItem.suggestedTask.due && (
            <span className="thread-note__due">{listItem.suggestedTask.due}</span>
          )}
          <button type="button" className="btn-primary" onClick={() => actions.decideTask(true)}>
            {t('tAdd')}
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('toastTaskDismissed')}
            title={t('toastTaskDismissed')}
            onClick={() => actions.decideTask(false)}
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      )}
      {listItem?.suggestedTask && listItem.taskState === 'accepted' && (
        <div className="thread-note">
          <Icon name="check" size={16} className="thread-note__ok" />
          <span className="thread-note__label">{t('inYourTasks')}</span>
          <span className="thread-note__text">{listItem.suggestedTask.label}</span>
          {listItem.suggestedTask.due && (
            <span className="thread-note__due">{listItem.suggestedTask.due}</span>
          )}
        </div>
      )}

      {mbox !== 'inbox' && (
        <div className="thread-note">
          <span className="thread-note__label">
            {mbox === 'spam' ? t('mboxSpam') : t('mboxSent')}
          </span>
          <span className="thread-note__text">
            {mbox === 'spam' ? t('mboxSpamNote') : t('mboxSentNote')}
          </span>
          {mbox === 'spam' && (
            <button type="button" className="btn-primary" onClick={actions.notSpam}>
              {t('notSpamBtn')}
            </button>
          )}
        </div>
      )}

      {newestFirst.slice(1).map((m) => (
        <MessageBox key={m.id} message={m} latest={false} />
      ))}

      {overrideMenuOpen && listItem && <OverrideMenu thread={listItem} />}
    </div>
  )
}
