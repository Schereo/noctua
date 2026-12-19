import { useEffect, useRef, useState } from 'react'
import { useT } from '@renderer/lib/i18n'
import type { StringKey } from '@renderer/i18n/strings'
import { SETTINGS_ORDER, usePaper, type SettingsSection } from '@renderer/stores/paper'
import { Icon, type IconName } from '@renderer/components/frame/Icon'
import { PartBoundary } from '@renderer/components/ErrorBoundary'
import { nextSelectionIndex, usePaperMove } from '@renderer/features/paper/list/list-helpers'
import { searchSettings, type SettingEntry } from './settings-search'
import { useExpertSettings } from './ui/useSetting'
import { GeneralPage } from './pages/GeneralPage'
import { AccountsPage } from './pages/AccountsPage'
import { OwlPage } from './pages/OwlPage'
import { MailPage } from './pages/MailPage'
import { CalendarPage } from './pages/CalendarPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { HelpPage } from './pages/HelpPage'

// Settings fill the window next to the top bar: a quiet page list on the left
// (with search), one page of grouped rows on the right. No cards anywhere.

const PAGES: Record<SettingsSection, { label: StringKey; icon: IconName }> = {
  general: { label: 'setGeneral', icon: 'settings' },
  accounts: { label: 'setAccounts', icon: 'user' },
  owl: { label: 'setOwl', icon: 'owl' },
  mail: { label: 'setMail', icon: 'unread' },
  calendar: { label: 'setCalendar', icon: 'calendar' },
  privacy: { label: 'setPrivacy', icon: 'lock' },
  help: { label: 'setHelp', icon: 'help' }
}

function Page({ page }: { page: SettingsSection }): React.JSX.Element {
  switch (page) {
    case 'general':
      return <GeneralPage />
    case 'accounts':
      return <AccountsPage />
    case 'owl':
      return <OwlPage />
    case 'mail':
      return <MailPage />
    case 'calendar':
      return <CalendarPage />
    case 'privacy':
      return <PrivacyPage />
    case 'help':
      return <HelpPage />
  }
}

/**
 * Scrolls to the row `focus` names and flashes it. Pages load their data
 * after the first paint, so the row is looked for over a few frames.
 */
function useFocusRow(main: React.RefObject<HTMLDivElement | null>, page: SettingsSection): void {
  const focus = usePaper((s) => s.settingsFocus)
  const clearFocus = usePaper((s) => s.clearSettingsFocus)
  useEffect(() => {
    const root = main.current
    if (!root) return
    if (!focus) {
      root.scrollTo(0, 0)
      return
    }
    let frame = 0
    let tries = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const find = (): void => {
      const el = root.querySelector<HTMLElement>(`[data-setting="${CSS.escape(focus)}"]`)
      if (!el) {
        if (++tries < 60) frame = requestAnimationFrame(find)
        else clearFocus()
        return
      }
      el.scrollIntoView({ block: 'center' })
      el.setAttribute('data-flash', '')
      timer = setTimeout(() => el.removeAttribute('data-flash'), 1600)
      clearFocus()
    }
    frame = requestAnimationFrame(find)
    return () => {
      cancelAnimationFrame(frame)
      if (timer) clearTimeout(timer)
    }
  }, [main, page, focus, clearFocus])
}

function SearchResults({
  results,
  onOpen
}: {
  results: SettingEntry[]
  onOpen: (entry: SettingEntry) => void
}): React.JSX.Element {
  const t = useT()
  if (results.length === 0) {
    return (
      <div className="sp">
        <p className="sp__sub">{t('setSearchNone')}</p>
      </div>
    )
  }
  return (
    <div className="sp">
      <h1 className="sp__title">{t('setSearchResults')}</h1>
      <ul className="sresults">
        {results.map((r) => (
          <li key={`${r.page}-${r.id}`}>
            <button type="button" className="sresult" onClick={() => onOpen(r)}>
              <span className="sresult__label">
                {t(r.label)}
                {r.expert && <span className="sp__tag">{t('setExpertTag')}</span>}
              </span>
              <span className="sresult__page">{t(PAGES[r.page].label)}</span>
              {r.desc && <span className="sresult__desc">{t(r.desc)}</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function SettingsView(): React.JSX.Element {
  const t = useT()
  const page = usePaper((s) => s.setSel)
  const setPage = usePaper((s) => s.setSetSel)
  const openSettings = usePaper((s) => s.openSettings)
  const setView = usePaper((s) => s.setView)
  const [expert, setExpert] = useExpertSettings()
  const [query, setQuery] = useState('')
  const main = useRef<HTMLDivElement>(null)
  useFocusRow(main, page)

  usePaperMove((dir) => {
    if (usePaper.getState().view !== 'settings' || query) return
    const idx = nextSelectionIndex(SETTINGS_ORDER.indexOf(page), dir, SETTINGS_ORDER.length)
    if (idx >= 0) setPage(SETTINGS_ORDER[idx])
  })

  const results = query.trim() ? searchSettings(query, t) : null
  const open = (entry: SettingEntry): void => {
    if (entry.expert && !expert) void setExpert(true)
    setQuery('')
    openSettings(entry.page, entry.id)
  }

  return (
    <div className="settings-view">
      <nav className="settings-nav" aria-label={t('frameSettings')}>
        <button type="button" className="settings-nav__back" onClick={() => setView('inbox')}>
          <Icon name="back" size={16} />
          {t('setBackToMail')}
          <kbd>esc</kbd>
        </button>
        <div className="settings-nav__title">{t('frameSettings')}</div>
        <label className="settings-search">
          <Icon name="search" size={16} />
          <input
            type="search"
            value={query}
            placeholder={t('setSearch')}
            aria-label={t('setSearch')}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results?.[0]) open(results[0])
              if (e.key === 'Escape' && query) {
                e.stopPropagation()
                setQuery('')
              }
            }}
          />
        </label>
        <div className="settings-pages">
          {SETTINGS_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              aria-current={!results && page === id ? 'page' : undefined}
              onClick={() => {
                setQuery('')
                setPage(id)
              }}
            >
              <Icon name={PAGES[id].icon} size={18} />
              {t(PAGES[id].label)}
            </button>
          ))}
        </div>
        {expert && (
          <div className="settings-nav__expert">
            {t('setExpertOnNote')}{' '}
            <button type="button" className="slink" onClick={() => void setExpert(false)}>
              {t('setTurnOff')}
            </button>
          </div>
        )}
      </nav>
      <div className="settings-main" ref={main}>
        {results ? (
          <SearchResults results={results} onOpen={open} />
        ) : (
          <PartBoundary resetKeys={[page]}>
            <Page page={page} />
          </PartBoundary>
        )}
      </div>
    </div>
  )
}
