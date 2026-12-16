import { TEXT_SIZES, usePaper } from '@renderer/stores/paper'
import { PANE_LIMITS } from '@renderer/features/paper/pane-layout'
import { useT } from '@renderer/lib/i18n'
import {
  DensityPicker,
  ModePicker,
  ThemePicker
} from '@renderer/features/appearance/AppearanceControls'
import { SheetShell } from './SheetShell'

/** Settings › Appearance: theme, light or dark, text size, list, folders and keys. */
export function AppearanceSheet(): React.JSX.Element {
  const t = useT()
  const showFolders = usePaper((s) => s.showFolders)
  const setShowFolders = usePaper((s) => s.setShowFolders)
  const textSize = usePaper((s) => s.textSize)
  const setTextSize = usePaper((s) => s.setTextSize)
  const singleKeys = usePaper((s) => s.singleKeys)
  const setSingleKeys = usePaper((s) => s.setSingleKeys)
  const resetPaneWidths = (): void => {
    const { setPaneWidth } = usePaper.getState()
    for (const id of ['list', 'rail'] as const) {
      setPaneWidth(id, PANE_LIMITS[id].default, id === 'rail')
    }
  }
  return (
    <SheetShell title={t('appearanceHead')} sub={t('appearanceIntro')}>
      <div className="mlabel" style={{ marginTop: 22, color: 'var(--muted)' }}>
        {t('themePickHead')}
      </div>
      <ThemePicker withDescriptions />
      <div className="mlabel" style={{ marginTop: 26, color: 'var(--muted)' }}>
        {t('modeHead')}
      </div>
      <ModePicker />
      <div className="mlabel" style={{ marginTop: 26, color: 'var(--muted)' }}>
        {t('densityHead')}
      </div>
      <DensityPicker />
      <div className="appearance-note">
        <span>{t('densityHint')}</span>
      </div>
      <div className="mlabel" style={{ marginTop: 26, color: 'var(--muted)' }}>
        {t('textSizeHead')}
      </div>
      <div className="segmented" role="radiogroup" aria-label={t('textSizeHead')}>
        {TEXT_SIZES.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={textSize === id}
            onClick={() => setTextSize(id)}
          >
            {t(
              id === 'default'
                ? 'textSizeDefault'
                : id === 'large'
                  ? 'textSizeLarge'
                  : 'textSizeLarger'
            )}
          </button>
        ))}
      </div>
      <div className="appearance-note">
        <span>{t('textSizeHint')}</span>
      </div>
      <div className="mlabel" style={{ marginTop: 26, color: 'var(--muted)' }}>
        {t('panesHead')}
      </div>
      <div className="appearance-note" style={{ alignItems: 'center' }}>
        <span style={{ flex: 1 }}>{t('panesHint')}</span>
        <button type="button" className="appearance-reset" onClick={resetPaneWidths}>
          {t('panesReset')}
        </button>
      </div>
      <div className="mlabel" style={{ marginTop: 26, color: 'var(--muted)' }}>
        {t('mailboxHead')}
      </div>
      <label className="appearance-check" htmlFor="appearance-show-folders">
        <input
          id="appearance-show-folders"
          type="checkbox"
          checked={showFolders}
          onChange={(e) => setShowFolders(e.target.checked)}
        />
        <span>
          <strong>{t('showFoldersLabel')}</strong>
          <small>{t('showFoldersHint')}</small>
        </span>
      </label>
      <div className="appearance-note">
        <span className="mlabel" style={{ color: 'var(--ac)' }}>
          {t('junkAlways')}
        </span>
        <span>{t('junkAlwaysNote')}</span>
      </div>
      <div className="mlabel" style={{ marginTop: 26, color: 'var(--muted)' }}>
        {t('keyboardHead')}
      </div>
      <label className="appearance-check" htmlFor="appearance-single-keys">
        <input
          id="appearance-single-keys"
          type="checkbox"
          checked={singleKeys}
          onChange={(e) => setSingleKeys(e.target.checked)}
        />
        <span>
          <strong>{t('singleKeysLabel')}</strong>
          <small>{t('singleKeysHint')}</small>
        </span>
      </label>
    </SheetShell>
  )
}
