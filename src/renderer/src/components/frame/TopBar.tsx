import { useState } from 'react'
import { usePaper } from '@renderer/stores/paper'
import { useT } from '@renderer/lib/i18n'
import { useLocalOnly } from '@renderer/queries/intel'
import { AppearancePopover } from '@renderer/features/appearance/AppearancePopover'
import { Icon } from './Icon'

/**
 * Top bar: sidebar toggle, name, the search field that opens the search
 * overlay (/ and ⌘K), "Local only" when it is on, and the appearance switch.
 * Leaves room on the left for the macOS window buttons (window-chrome.ts).
 */
export function TopBar(): React.JSX.Element {
  const t = useT()
  const toggleSidebar = usePaper((s) => s.toggleSidebar)
  const sidebarOpen = usePaper((s) => s.sidebarOpen)
  const localOnly = useLocalOnly().data === true
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  return (
    <header className="topbar titlebar-drag">
      <button
        type="button"
        className="icon-btn titlebar-no-drag"
        aria-label={t('frameSidebarToggle')}
        aria-expanded={sidebarOpen}
        title={t('frameSidebarToggle')}
        onClick={toggleSidebar}
      >
        <Icon name="sidebar" />
      </button>
      <div className="topbar__brand">
        <Icon name="owl" size={22} strokeWidth={1.9} className="topbar__logo" />
        <span>Noctua</span>
      </div>
      <div className="topbar__search-slot">
        <button
          type="button"
          className="topbar__search titlebar-no-drag"
          aria-label={t('frameSearch')}
          aria-keyshortcuts="/ Meta+K"
          onClick={() => {
            usePaper.getState().setHelpOpen(false)
            usePaper.getState().setPaletteOpen(true)
          }}
        >
          <Icon name="search" size={18} />
          <span className="topbar__search-text">{t('frameSearch')}</span>
          <kbd>/</kbd>
          <kbd>⌘K</kbd>
        </button>
      </div>
      <div className="topbar__end titlebar-no-drag">
        {localOnly && (
          <button
            type="button"
            className="localonly-badge"
            title={t('localOnlyBadgeTip')}
            onClick={() => {
              const paper = usePaper.getState()
              paper.setSetSel('intel')
              paper.setView('settings')
            }}
          >
            <span aria-hidden="true" className="localonly-badge__dot dot" />
            {t('localOnlyBadge')}
          </button>
        )}
        <div className="topbar__appearance">
          <button
            type="button"
            className="icon-btn"
            data-appearance-trigger
            aria-label={t('appearanceHead')}
            aria-expanded={appearanceOpen}
            title={t('appearanceHead')}
            onClick={() => setAppearanceOpen((open) => !open)}
          >
            <Icon name="palette" />
          </button>
          {appearanceOpen && <AppearancePopover onClose={() => setAppearanceOpen(false)} />}
        </div>
      </div>
    </header>
  )
}
