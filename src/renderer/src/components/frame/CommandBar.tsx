import { usePaper } from '@renderer/stores/paper'
import { useT } from '@renderer/lib/i18n'
import type { StringKey } from '@renderer/i18n/strings'
import { useThreads } from '@renderer/queries/threads'
import { Icon, type IconName } from './Icon'

type CmdAction =
  | 'reply'
  | 'replyAll'
  | 'forward'
  | 'scheduleMeeting'
  | 'dictate'
  | 'file'
  | 'delete'
  | 'spam'
  | 'notSpam'
  | 'toggleRead'
  | 'toggleFlag'

interface CmdItem {
  action: CmdAction
  icon: IconName
  label: StringKey
  /** Key hint; single-letter keys only show when single keys are on. */
  kbd?: string
  /** Labelled: the actions you take most; the rest are icons with a tooltip. */
  labelled?: boolean
  accent?: boolean
}

const READ_FLAG: CmdItem[] = [
  { action: 'toggleRead', icon: 'unread', label: 'barReadToggle', kbd: 'U' },
  { action: 'toggleFlag', icon: 'flag', label: 'barFlagToggle', kbd: 'S' }
]

function itemsFor(mbox: 'inbox' | 'sent' | 'spam'): CmdItem[][] {
  if (mbox === 'spam') {
    return [
      [{ action: 'notSpam', icon: 'notJunk', label: 'barNotJunk', labelled: true }],
      [{ action: 'delete', icon: 'trash', label: 'barDelete', kbd: '⌫' }, ...READ_FLAG]
    ]
  }
  if (mbox === 'sent') {
    return [
      [{ action: 'forward', icon: 'forward', label: 'mailActForward', kbd: 'F', labelled: true }],
      [
        { action: 'scheduleMeeting', icon: 'meeting', label: 'otSchedule' },
        { action: 'delete', icon: 'trash', label: 'barDelete', kbd: '⌫' },
        ...READ_FLAG
      ]
    ]
  }
  return [
    [
      { action: 'reply', icon: 'reply', label: 'barReply', kbd: 'R', labelled: true },
      { action: 'replyAll', icon: 'replyAll', label: 'barReplyAll', kbd: 'A', labelled: true },
      { action: 'forward', icon: 'forward', label: 'mailActForward', kbd: 'F', labelled: true },
      {
        action: 'dictate',
        icon: 'mic',
        label: 'barDictate',
        kbd: '⌘D',
        labelled: true,
        accent: true
      }
    ],
    [
      { action: 'file', icon: 'archive', label: 'barArchive', kbd: 'E' },
      { action: 'delete', icon: 'trash', label: 'barDelete', kbd: '⌫' },
      { action: 'spam', icon: 'junk', label: 'barJunk' },
      ...READ_FLAG,
      { action: 'scheduleMeeting', icon: 'meeting', label: 'otSchedule' }
    ]
  ]
}

/**
 * Command bar above the open email. Fires the same paper:mail actions as the
 * keys, so EmailSheet stays the only place that changes threads.
 */
export function CommandBar(): React.JSX.Element {
  const t = useT()
  const filter = usePaper((s) => s.filter)
  const mbox = usePaper((s) => s.mbox)
  const folderId = usePaper((s) => s.folderId)
  const hiddenThreads = usePaper((s) => s.hiddenThreads)
  const singleKeys = usePaper((s) => s.singleKeys)
  const threads = useThreads(filter, mbox, folderId)
  const hasThread = (threads.data ?? []).some((r) => !hiddenThreads.has(r.threadKey))
  const run = (action: CmdAction): void => {
    window.dispatchEvent(new CustomEvent('paper:mail', { detail: action }))
  }
  const keyShown = (kbd: string | undefined): string | undefined =>
    kbd && (singleKeys || kbd.startsWith('⌘')) ? kbd : undefined
  return (
    <div className="cmdbar" role="toolbar" aria-label={t('barAria')}>
      {itemsFor(mbox).map((group, index) => (
        <div key={index} className="cmdbar__group">
          {group.map((item) => {
            const name = t(item.label)
            const kbd = keyShown(item.kbd)
            const tip = kbd ? t('frameKeyHint', { label: name, key: kbd }) : name
            return (
              <button
                key={item.action}
                type="button"
                className="cmdbar__item"
                data-accent={item.accent === true}
                disabled={!hasThread}
                title={tip}
                aria-label={item.labelled ? undefined : name}
                aria-keyshortcuts={kbd?.replace('⌘', 'Meta+')}
                onClick={() => run(item.action)}
              >
                <Icon name={item.icon} size={18} />
                {item.labelled && (
                  <>
                    <span>{name}</span>
                    {kbd && <kbd>{kbd}</kbd>}
                  </>
                )}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
