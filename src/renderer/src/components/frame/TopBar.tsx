import { usePaper } from '@renderer/stores/paper'
import { useT } from '@renderer/lib/i18n'
import { AiStatus } from './AiStatus'
import { Icon } from './Icon'

/**
 * Top bar: sidebar toggle, name, the search field that opens the search
 * overlay (/ and ⌘K), and the AI status dot. The theme is picked in Settings.
 * Leaves room on the left for the macOS window buttons (window-chrome.ts).
 */
export function TopBar(): React.JSX.Element {
  const t = useT()
  const toggleSidebar = usePaper((s) => s.toggleSidebar)
  const sidebarOpen = usePaper((s) => s.sidebarOpen)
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
        <AiStatus />
      </div>
    </header>
  )
}
