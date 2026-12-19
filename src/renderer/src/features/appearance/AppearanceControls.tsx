import { usePaper, type Density } from '@renderer/stores/paper'
import { useT } from '@renderer/lib/i18n'
import type { StringKey } from '@renderer/i18n/strings'
import { resolveScheme } from '@renderer/theme/apply'
import {
  COLOR_MODES,
  COLOR_THEMES,
  PALETTES,
  type ColorMode,
  type ColorTheme
} from '@renderer/theme/themes'

/**
 * The appearance choices, shared by the top bar's Appearance popover and
 * Settings › Appearance: theme, light/dark/system and list density.
 */

const THEME_LABELS: Record<ColorTheme, { name: StringKey; desc: StringKey }> = {
  noctua: { name: 'themeNoctua', desc: 'themeNoctuaDesc' },
  paper: { name: 'themePaper', desc: 'themePaperDesc' },
  nord: { name: 'themeNord', desc: 'themeNordDesc' },
  catppuccin: { name: 'themeCatppuccin', desc: 'themeCatppuccinDesc' },
  contrast: { name: 'themeContrast', desc: 'themeContrastDesc' }
}

const MODE_LABELS: Record<ColorMode, StringKey> = {
  light: 'modeLight',
  dark: 'modeDark',
  system: 'modeSystem'
}

const DENSITY_LABELS: Record<Density, StringKey> = {
  comfortable: 'densityComfortable',
  compact: 'densityCompact'
}

/** A theme as a small picture of the window: app, content, text and accent. */
function ThemeSwatch({ theme }: { theme: ColorTheme }): React.JSX.Element {
  const mode = usePaper((s) => s.colorMode)
  const c = PALETTES[theme][resolveScheme(mode)]
  return (
    <span className="theme-swatch" aria-hidden="true" style={{ background: c.app }}>
      <span className="theme-swatch__pane" style={{ background: c.pane, borderColor: c.border }} />
      <span
        className="theme-swatch__content"
        style={{ background: c.content, borderColor: c.border }}
      >
        <span style={{ background: c.text }} />
        <span style={{ background: c.text3 }} />
        <span className="theme-swatch__accent" style={{ background: c.accent }} />
      </span>
    </span>
  )
}

export function ThemePicker({
  withDescriptions
}: {
  withDescriptions: boolean
}): React.JSX.Element {
  const t = useT()
  const theme = usePaper((s) => s.colorTheme)
  const setTheme = usePaper((s) => s.setColorTheme)
  return (
    <div
      className="theme-picker"
      data-described={withDescriptions}
      role="radiogroup"
      aria-label={t('themePickHead')}
    >
      {COLOR_THEMES.map((id) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={theme === id}
          className="theme-option"
          onClick={() => setTheme(id)}
        >
          <ThemeSwatch theme={id} />
          <span className="theme-option__name">{t(THEME_LABELS[id].name)}</span>
          {withDescriptions && (
            <span className="theme-option__desc">{t(THEME_LABELS[id].desc)}</span>
          )}
        </button>
      ))}
    </div>
  )
}

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  labels
}: {
  label: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  labels: Record<T, StringKey>
}): React.JSX.Element {
  const t = useT()
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((id) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          onClick={() => onChange(id)}
        >
          {t(labels[id])}
        </button>
      ))}
    </div>
  )
}

export function ModePicker(): React.JSX.Element {
  const t = useT()
  const mode = usePaper((s) => s.colorMode)
  const setMode = usePaper((s) => s.setColorMode)
  return (
    <Segmented
      label={t('modeHead')}
      options={COLOR_MODES}
      value={mode}
      onChange={setMode}
      labels={MODE_LABELS}
    />
  )
}

export function DensityPicker(): React.JSX.Element {
  const t = useT()
  const density = usePaper((s) => s.density)
  const setDensity = usePaper((s) => s.setDensity)
  return (
    <Segmented
      label={t('densityHead')}
      options={['comfortable', 'compact'] as const}
      value={density}
      onChange={setDensity}
      labels={DENSITY_LABELS}
    />
  )
}
