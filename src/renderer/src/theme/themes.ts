/**
 * Colour themes: one set of named colour roles per theme and scheme. Components
 * only use the roles (CSS custom properties such as --text or --accent), never a
 * hex value, so a theme is data. test/renderer/theme-contrast.test.ts holds every
 * palette to WCAG AA.
 */

export const COLOR_THEMES = ['noctua', 'paper', 'nord', 'catppuccin', 'contrast'] as const
export type ColorTheme = (typeof COLOR_THEMES)[number]

/** light, dark, or follow the system setting */
export const COLOR_MODES = ['light', 'dark', 'system'] as const
export type ColorMode = (typeof COLOR_MODES)[number]
export type ColorScheme = 'light' | 'dark'

export interface Palette {
  /** Window background behind the panes */
  app: string
  /** Side panes: sidebar, list, owl */
  pane: string
  /** Reading surface: the open email, forms */
  content: string
  /** Cards, popovers and dialogs above the content */
  raised: string
  hover: string
  selected: string
  /** Dividers */
  border: string
  /** Edges of inputs and controls (3:1) */
  borderStrong: string
  text: string
  text2: string
  text3: string
  accent: string
  accentHover: string
  onAccent: string
  accentSubtle: string
  unread: string
  danger: string
  dangerSubtle: string
  success: string
  successSubtle: string
  warning: string
  warningSubtle: string
  flag: string
  focus: string
  /** The owl bar and other places where the owl speaks */
  owl: string
  owlBg: string
  owlLine: string
  onOwl: string
}
export type ColorRole = keyof Palette

export const PALETTES: Record<ColorTheme, Record<ColorScheme, Palette>> = {
  noctua: {
    light: {
      app: '#f3f4f6',
      pane: '#fbfbfc',
      content: '#ffffff',
      raised: '#ffffff',
      hover: '#eef0f3',
      selected: '#e3eafc',
      border: '#e1e4e8',
      borderStrong: '#868e99',
      text: '#16191d',
      text2: '#454c56',
      text3: '#5b636e',
      accent: '#1f56d1',
      accentHover: '#1846b0',
      onAccent: '#ffffff',
      accentSubtle: '#e8eefc',
      unread: '#1f56d1',
      danger: '#c0251a',
      dangerSubtle: '#fdecea',
      success: '#1b7a3a',
      successSubtle: '#e6f4ea',
      warning: '#975a00',
      warningSubtle: '#fdf1dc',
      flag: '#c0251a',
      focus: '#1f56d1',
      owl: '#5b3fa0',
      owlBg: '#f4f0fc',
      owlLine: '#8a72c8',
      onOwl: '#ffffff',
    },
    dark: {
      app: '#0f1114',
      pane: '#16181c',
      content: '#1b1e22',
      raised: '#23262b',
      hover: '#23262c',
      selected: '#1d2c4f',
      border: '#2c3037',
      borderStrong: '#747d89',
      text: '#eceef1',
      text2: '#c2c7cf',
      text3: '#b4bac3',
      accent: '#8fb2ff',
      accentHover: '#a9c4ff',
      onAccent: '#0f1114',
      accentSubtle: '#1d2c4f',
      unread: '#8fb2ff',
      danger: '#ff9e95',
      dangerSubtle: '#3a1f1e',
      success: '#72d08d',
      successSubtle: '#183224',
      warning: '#f2b65c',
      warningSubtle: '#3a2c14',
      flag: '#ff9e95',
      focus: '#8fb2ff',
      owl: '#c9b8f5',
      owlBg: '#2c2740',
      owlLine: '#8a76c4',
      onOwl: '#1b1e22',
    }
  },
  paper: {
    light: {
      app: '#ebe6db',
      pane: '#f4f1ea',
      content: '#fdfcf8',
      raised: '#fdfcf8',
      hover: '#ece6d9',
      selected: '#eadcc4',
      border: '#dad4c6',
      borderStrong: '#8a826f',
      text: '#17150f',
      text2: '#463f31',
      text3: '#5a5344',
      accent: '#a3341e',
      accentHover: '#862917',
      onAccent: '#fdfcf8',
      accentSubtle: '#f3e3d6',
      unread: '#a3341e',
      danger: '#a3341e',
      dangerSubtle: '#f6e0d9',
      success: '#2f6b3a',
      successSubtle: '#e3eedf',
      warning: '#8a5a00',
      warningSubtle: '#f5ead2',
      flag: '#a3341e',
      focus: '#a3341e',
      owl: '#6a3f8a',
      owlBg: '#f3ecf3',
      owlLine: '#8d6aa6',
      onOwl: '#ffffff',
    },
    dark: {
      app: '#121009',
      pane: '#17150f',
      content: '#1e1b15',
      raised: '#26221b',
      hover: '#26221b',
      selected: '#3b3024',
      border: '#3a352b',
      borderStrong: '#857c6c',
      text: '#efe9dc',
      text2: '#d3cab7',
      text3: '#c8bfad',
      accent: '#f19f87',
      accentHover: '#f6b6a3',
      onAccent: '#17150f',
      accentSubtle: '#3a261d',
      unread: '#f19f87',
      danger: '#f19f87',
      dangerSubtle: '#3a2419',
      success: '#93cc9e',
      successSubtle: '#1f2e21',
      warning: '#e6bb6a',
      warningSubtle: '#352a15',
      flag: '#f19f87',
      focus: '#f19f87',
      owl: '#dcbde9',
      owlBg: '#30252f',
      owlLine: '#9a78b3',
      onOwl: '#1e1b15',
    }
  },
  nord: {
    light: {
      app: '#e5e9f0',
      pane: '#eceff4',
      content: '#f8f9fb',
      raised: '#ffffff',
      hover: '#e2e7ef',
      selected: '#d8e2ef',
      border: '#d8dee9',
      borderStrong: '#7b8698',
      text: '#2e3440',
      text2: '#3b4252',
      text3: '#4c566a',
      accent: '#3f5f88',
      accentHover: '#334f73',
      onAccent: '#ffffff',
      accentSubtle: '#dde6f1',
      unread: '#5e81ac',
      danger: '#a6434d',
      dangerSubtle: '#f4e3e5',
      success: '#4e6b37',
      successSubtle: '#e5eedd',
      warning: '#86621a',
      warningSubtle: '#f5ecd6',
      flag: '#a6434d',
      focus: '#5e81ac',
      owl: '#7a4f74',
      owlBg: '#f5eff4',
      owlLine: '#a27d9c',
      onOwl: '#ffffff',
    },
    dark: {
      app: '#242933',
      pane: '#2e3440',
      content: '#323846',
      raised: '#3b4252',
      hover: '#3b4252',
      selected: '#3e4a5c',
      border: '#3b4252',
      borderStrong: '#7b88a1',
      text: '#eceff4',
      text2: '#d8dee9',
      text3: '#c5ccd8',
      accent: '#96cad8',
      accentHover: '#b0d8e3',
      onAccent: '#2e3440',
      accentSubtle: '#3a4a5a',
      unread: '#88c0d0',
      danger: '#eba7ad',
      dangerSubtle: '#4a3640',
      success: '#b4cba0',
      successSubtle: '#36443a',
      warning: '#ebcb8b',
      warningSubtle: '#4a4535',
      flag: '#eba7ad',
      focus: '#88c0d0',
      owl: '#d7b9d1',
      owlBg: '#463f53',
      owlLine: '#b48ead',
      onOwl: '#323846',
    }
  },
  catppuccin: {
    light: {
      app: '#e6e9ef',
      pane: '#eff1f5',
      content: '#fbfbfd',
      raised: '#ffffff',
      hover: '#e6e9ef',
      selected: '#e4e8f8',
      border: '#ccd0da',
      borderStrong: '#7c7f93',
      text: '#4c4f69',
      text2: '#5c5f77',
      text3: '#5c5f77',
      accent: '#1a58dc',
      accentHover: '#1448b8',
      onAccent: '#ffffff',
      accentSubtle: '#e3e9fb',
      unread: '#8839ef',
      danger: '#c50d35',
      dangerSubtle: '#f7e0e5',
      success: '#2c701d',
      successSubtle: '#e2efdc',
      warning: '#8c5008',
      warningSubtle: '#f8ebd7',
      flag: '#c50d35',
      focus: '#1e66f5',
      owl: '#7027d6',
      owlBg: '#f2ecfd',
      owlLine: '#8839ef',
      onOwl: '#ffffff',
    },
    dark: {
      app: '#11111b',
      pane: '#181825',
      content: '#1e1e2e',
      raised: '#313244',
      hover: '#313244',
      selected: '#363a58',
      border: '#313244',
      borderStrong: '#7f849c',
      text: '#cdd6f4',
      text2: '#bac2de',
      text3: '#bac2de',
      accent: '#a3c3fb',
      accentHover: '#b8d1fc',
      onAccent: '#11111b',
      accentSubtle: '#2a3350',
      unread: '#cba6f7',
      danger: '#f6a5bb',
      dangerSubtle: '#3f2530',
      success: '#a6e3a1',
      successSubtle: '#25352a',
      warning: '#f9e2af',
      warningSubtle: '#3d3828',
      flag: '#f6a5bb',
      focus: '#89b4fa',
      owl: '#cba6f7',
      owlBg: '#3a3150',
      owlLine: '#9a7cc9',
      onOwl: '#1e1e2e',
    }
  },
  contrast: {
    light: {
      app: '#ffffff',
      pane: '#ffffff',
      content: '#ffffff',
      raised: '#ffffff',
      hover: '#e8e8e8',
      selected: '#d6e2ff',
      border: '#595959',
      borderStrong: '#000000',
      text: '#000000',
      text2: '#1a1a1a',
      text3: '#333333',
      accent: '#0033b3',
      accentHover: '#002480',
      onAccent: '#ffffff',
      accentSubtle: '#d6e2ff',
      unread: '#0033b3',
      danger: '#8a0008',
      dangerSubtle: '#ffe0e0',
      success: '#004d15',
      successSubtle: '#d9f2df',
      warning: '#5c3400',
      warningSubtle: '#ffefcc',
      flag: '#8a0008',
      focus: '#000000',
      owl: '#4b0099',
      owlBg: '#f3eaff',
      owlLine: '#4b0099',
      onOwl: '#ffffff',
    },
    dark: {
      app: '#000000',
      pane: '#000000',
      content: '#000000',
      raised: '#0d0d0d',
      hover: '#1f1f1f',
      selected: '#1a2f66',
      border: '#8c8c8c',
      borderStrong: '#ffffff',
      text: '#ffffff',
      text2: '#f0f0f0',
      text3: '#d9d9d9',
      accent: '#9ec1ff',
      accentHover: '#c2d7ff',
      onAccent: '#000000',
      accentSubtle: '#1a2f66',
      unread: '#ffe14d',
      danger: '#ff9d9d',
      dangerSubtle: '#3d0000',
      success: '#7deb98',
      successSubtle: '#00290c',
      warning: '#ffd166',
      warningSubtle: '#332500',
      flag: '#ff9d9d',
      focus: '#ffe14d',
      owl: '#e0c8ff',
      owlBg: '#1e0f33',
      owlLine: '#c9a6ff',
      onOwl: '#000000',
    }
  }
}

/** Shape and type that come with a theme besides its colours. */
interface ThemeStyle {
  /** Square corners (Letterpress) instead of 8 px controls and 12 px cards */
  square: boolean
  /** Serif for mail text and headings (Letterpress) */
  serifReading: boolean
}

export const THEME_STYLES: Record<ColorTheme, ThemeStyle> = {
  noctua: { square: false, serifReading: false },
  paper: { square: true, serifReading: true },
  nord: { square: false, serifReading: false },
  catppuccin: { square: false, serifReading: false },
  contrast: { square: false, serifReading: false }
}

/** CSS custom property of a role: text2 → --text-2, borderStrong → --border-strong. */
export function roleVar(role: ColorRole): string {
  return `--${role.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/(\d)/, '-$1')}`
}

const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif"
const SERIF = "'Newsreader', Georgia, serif"
const CODE = "ui-monospace, 'SF Mono', Menlo, 'IBM Plex Mono', monospace"
const TYPEWRITER = "'IBM Plex Mono', ui-monospace, monospace"

/** Every custom property a theme sets on the document root. */
export function themeVariables(theme: ColorTheme, scheme: ColorScheme): Record<string, string> {
  const palette = PALETTES[theme][scheme]
  const style = THEME_STYLES[theme]
  const vars: Record<string, string> = {}
  for (const role of Object.keys(palette) as ColorRole[]) vars[roleVar(role)] = palette[role]
  vars['--font-ui'] = SANS
  vars['--font-reading'] = style.serifReading ? SERIF : SANS
  vars['--font-code'] = CODE
  // Key hints: monospace only where the theme is typewriter-like
  vars['--font-kbd'] = style.square ? TYPEWRITER : SANS
  vars['--r-control'] = style.square ? '0px' : '8px'
  vars['--r-card'] = style.square ? '0px' : '12px'
  return vars
}

export function isColorTheme(value: unknown): value is ColorTheme {
  return typeof value === 'string' && (COLOR_THEMES as readonly string[]).includes(value)
}

export function isColorMode(value: unknown): value is ColorMode {
  return typeof value === 'string' && (COLOR_MODES as readonly string[]).includes(value)
}
