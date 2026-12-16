import {
  THEME_STYLES,
  isColorMode,
  isColorTheme,
  themeVariables,
  type ColorMode,
  type ColorScheme,
  type ColorTheme
} from './themes'

export interface Appearance {
  theme: ColorTheme
  mode: ColorMode
}

export const DEFAULT_APPEARANCE: Appearance = { theme: 'noctua', mode: 'light' }

const DARK_QUERY = '(prefers-color-scheme: dark)'

export function systemScheme(): ColorScheme {
  return window.matchMedia?.(DARK_QUERY).matches ? 'dark' : 'light'
}

export function resolveScheme(mode: ColorMode): ColorScheme {
  return mode === 'system' ? systemScheme() : mode
}

/** Calls back when macOS switches between light and dark. */
export function onSystemSchemeChange(callback: () => void): () => void {
  const query = window.matchMedia?.(DARK_QUERY)
  if (!query) return () => {}
  query.addEventListener('change', callback)
  return () => query.removeEventListener('change', callback)
}

/**
 * Puts a theme on the document root: its colour roles, fonts and radii as
 * custom properties, plus data attributes for the few rules that depend on
 * the scheme (data-mode) or the shape (data-square). On the root, every part
 * of the window gets them: dialogs, the lock screen, the crash screen.
 */
export function applyAppearance(appearance: Appearance, root = document.documentElement): void {
  const scheme = resolveScheme(appearance.mode)
  for (const [name, value] of Object.entries(themeVariables(appearance.theme, scheme))) {
    root.style.setProperty(name, value)
  }
  root.dataset.colorTheme = appearance.theme
  root.dataset.mode = scheme
  root.dataset.square = String(THEME_STYLES[appearance.theme].square)
  root.style.colorScheme = scheme
  rememberAppearance(appearance)
}

// The last appearance is cached on this device so the first paint after a
// restart already has the right colours (the settings arrive a moment later).
const CACHE_KEY = 'noctua.appearance'

function rememberAppearance(appearance: Appearance): void {
  try {
    window.localStorage.setItem(CACHE_KEY, `${appearance.theme}:${appearance.mode}`)
  } catch {
    // storage unavailable: the settings still apply after the first paint
  }
}

export function cachedAppearance(): Appearance {
  try {
    const [theme, mode] = (window.localStorage.getItem(CACHE_KEY) ?? '').split(':')
    if (isColorTheme(theme) && isColorMode(mode)) return { theme, mode }
  } catch {
    // fall through to the default
  }
  return DEFAULT_APPEARANCE
}

/**
 * Theme and mode from the stored settings. Before ui.colorTheme existed, the
 * look came from the layout: Letterpress users keep their paper look as the
 * Letterpress theme, Classic users move to Noctua, and ui.theme gave the mode.
 * New users start on Noctua, light. `migrated` says the values were derived
 * and should be stored once (for new users too, see below).
 */
export function appearanceFromSettings(values: Partial<Record<string, string | null>>): {
  appearance: Appearance
  migrated: boolean
} {
  const theme = values['ui.colorTheme']
  const mode = values['ui.colorMode']
  if (isColorTheme(theme)) {
    return { appearance: { theme, mode: isColorMode(mode) ? mode : 'light' }, migrated: false }
  }
  const existingUser = values['noctua.onboarded'] === '1'
  // A new install stores the default right away: once onboarding has run,
  // a missing theme would otherwise read as an old Letterpress setup.
  if (!existingUser) return { appearance: DEFAULT_APPEARANCE, migrated: true }
  return {
    appearance: {
      theme: values['ui.layout'] === 'classic' ? 'noctua' : 'paper',
      mode: values['ui.theme'] === 'dark' ? 'dark' : 'light'
    },
    migrated: true
  }
}
