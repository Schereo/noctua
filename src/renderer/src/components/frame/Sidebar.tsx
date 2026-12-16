import { useMemo } from 'react'
import { usePaper } from '@renderer/stores/paper'
import { useT } from '@renderer/lib/i18n'
import type { StringKey } from '@renderer/i18n/strings'
import { useMboxCounts, useThreads } from '@renderer/queries/threads'
import { useFollowups } from '@renderer/queries/followups'
import { useTasks } from '@renderer/queries/tasks'
import { needsYou } from '@renderer/features/paper/priority'
import { FolderTree } from '@renderer/features/paper/FolderTree'
import { useOwl } from '@renderer/stores/owl'
import { Icon, type IconName } from './Icon'

/** Width of the sidebar, open and collapsed to icons (CSS .sidebar). */
export const SIDEBAR_WIDTH = { open: 208, collapsed: 64 } as const

interface ViewItem {
  id: string
  label: StringKey
  icon: IconName
  /** Key hint, shown only when it works (single keys can be off). */
  kbd?: string
  count?: number
  active: boolean
  go: () => void
}

/**
 * Sidebar: New email, the views with their counts and keys, the folders of
 * every account on request ("Show folders"), and Settings. Collapses to an
 * icon rail; the names then live in the tooltips.
 */
export function Sidebar(): React.JSX.Element {
  const t = useT()
  const open = usePaper((s) => s.sidebarOpen)
  const view = usePaper((s) => s.view)
  const mbox = usePaper((s) => s.mbox)
  const folderId = usePaper((s) => s.folderId)
  const filter = usePaper((s) => s.filter)
  const needsYouOn = usePaper((s) => s.inboxFilters.has('needsYou'))
  const singleKeys = usePaper((s) => s.singleKeys)
  const showFolders = usePaper((s) => s.showFolders)
  const setShowFolders = usePaper((s) => s.setShowFolders)
  const counts = useMboxCounts(null)
  const followups = useFollowups()
  const tasks = useTasks('open')
  const unifiedInbox = useThreads(null, 'inbox', null)
  const needsYouCount = useMemo(
    () => (unifiedInbox.data ?? []).filter(needsYou).length,
    [unifiedInbox.data]
  )

  const inMail = view === 'inbox' || view === 'compose'
  const atUnifiedInbox = inMail && mbox === 'inbox' && folderId === null && filter === null
  const goInbox = (onlyNeedsYou: boolean): void => {
    const paper = usePaper.getState()
    paper.setView('inbox')
    if (paper.mbox !== 'inbox' || paper.folderId !== null || paper.filter !== null) {
      paper.openFolder({ accountId: null, mbox: 'inbox', folderId: null })
    }
    if (paper.inboxFilters.has('needsYou') !== onlyNeedsYou) paper.toggleInboxFilter('needsYou')
  }
  const items: ViewItem[] = [
    {
      id: 'inbox',
      label: 'frameInbox',
      icon: 'inbox',
      kbd: '⌘1',
      count: counts.data?.inbox,
      active: atUnifiedInbox && !needsYouOn,
      go: () => goInbox(false)
    },
    {
      id: 'needsYou',
      label: 'frameNeedsYou',
      icon: 'alert',
      kbd: singleKeys ? 'I' : undefined,
      count: needsYouCount,
      active: atUnifiedInbox && needsYouOn,
      go: () => goInbox(true)
    },
    {
      id: 'waiting',
      label: 'frameWaiting',
      icon: 'clock',
      kbd: '⌘2',
      count: followups.data?.length,
      active: view === 'waiting',
      go: () => usePaper.getState().setView('waiting')
    },
    {
      id: 'tasks',
      label: 'frameTasks',
      icon: 'tasks',
      kbd: '⌘3',
      count: tasks.data?.tasks.length,
      active: view === 'tasks',
      go: () => usePaper.getState().setView('tasks')
    },
    {
      id: 'calendar',
      label: 'frameCalendar',
      icon: 'calendar',
      kbd: '⌘4',
      active: view === 'calendar',
      go: () => usePaper.getState().setView('calendar')
    },
    {
      id: 'chat',
      label: 'frameAskOwl',
      icon: 'owl',
      kbd: singleKeys ? 'N' : undefined,
      active: view === 'chat',
      go: () => {
        usePaper.getState().setView('chat')
        useOwl.getState().requestFocus()
      }
    }
  ]

  const navButton = (
    item: Pick<ViewItem, 'label' | 'icon' | 'kbd' | 'count' | 'active' | 'go'> & { id: string }
  ): React.JSX.Element => {
    const name = t(item.label)
    const tip = item.kbd ? t('frameKeyHint', { label: name, key: item.kbd }) : name
    return (
      <button
        key={item.id}
        type="button"
        className="sidebar__item"
        data-active={item.active}
        aria-current={item.active ? 'page' : undefined}
        aria-label={open ? undefined : name}
        aria-keyshortcuts={item.kbd?.replace('⌘', 'Meta+')}
        title={tip}
        onClick={item.go}
      >
        <Icon name={item.icon} />
        {open && (
          <>
            <span className="sidebar__label">{name}</span>
            {item.count !== undefined && item.count > 0 && (
              <span className="sidebar__count">{item.count}</span>
            )}
            {item.kbd && <kbd>{item.kbd}</kbd>}
          </>
        )}
        {!open && item.count !== undefined && item.count > 0 && (
          <span className="sidebar__badge">{item.count > 99 ? '99+' : item.count}</span>
        )}
      </button>
    )
  }

  return (
    <nav className="sidebar" data-open={open} aria-label={t('frameViewsAria')}>
      <button
        type="button"
        className="sidebar__new btn-accent"
        aria-label={open ? undefined : t('frameNewEmail')}
        title={t('frameKeyHint', { label: t('frameNewEmail'), key: '⌘N' })}
        onClick={() => usePaper.getState().setView('compose')}
      >
        <Icon name="pen" size={18} strokeWidth={1.9} />
        {open && <span>{t('frameNewEmail')}</span>}
      </button>
      {items.map(navButton)}
      {open && (
        <>
          <button
            type="button"
            className="sidebar__folders-toggle"
            aria-expanded={showFolders}
            onClick={() => setShowFolders(!showFolders)}
          >
            <Icon name="down" size={16} strokeWidth={2} className="sidebar__chevron" />
            <span>{t(showFolders ? 'frameHideFolders' : 'frameShowFolders')}</span>
          </button>
          {showFolders && (
            <div className="sidebar__folders">
              <FolderTree showUserFolders />
            </div>
          )}
        </>
      )}
      <div className="sidebar__spacer" />
      {navButton({
        id: 'settings',
        label: 'frameSettings',
        icon: 'settings',
        kbd: '⌘,',
        active: view === 'settings',
        go: () => usePaper.getState().setView('settings')
      })}
    </nav>
  )
}
