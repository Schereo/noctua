import { describe, expect, it } from 'vitest'
import { COLOR_THEMES, PALETTES, type ColorRole } from '@renderer/theme/themes'

// WCAG 2.x relative luminance and contrast ratio for #rrggbb colours.
function luminance(hex: string): number {
  const channel = (offset: number): number => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const SURFACES: ColorRole[] = ['app', 'pane', 'content', 'raised', 'hover', 'selected']

/** [foreground, background, minimum ratio]: text 4.5:1, edges and focus 3:1 (WCAG 1.4.3, 1.4.11). */
function pairs(): Array<[ColorRole, ColorRole, number]> {
  const list: Array<[ColorRole, ColorRole, number]> = []
  for (const surface of SURFACES) {
    for (const text of ['text', 'text2', 'text3', 'accent'] as const)
      list.push([text, surface, 4.5])
  }
  for (const surface of ['content', 'raised', 'pane'] as const) {
    for (const tone of ['danger', 'success', 'warning'] as const) list.push([tone, surface, 4.5])
    list.push(['borderStrong', surface, 3], ['focus', surface, 3])
  }
  list.push(
    ['danger', 'dangerSubtle', 4.5],
    ['text', 'dangerSubtle', 4.5],
    ['warning', 'warningSubtle', 4.5],
    ['success', 'successSubtle', 4.5],
    ['onAccent', 'accent', 4.5],
    ['onAccent', 'accentHover', 4.5],
    ['text', 'accentSubtle', 4.5],
    ['unread', 'pane', 3],
    ['owl', 'owlBg', 4.5],
    ['text', 'owlBg', 4.5],
    ['owlLine', 'raised', 3],
    ['onOwl', 'owl', 4.5]
  )
  return list
}

describe('theme contrast (WCAG AA)', () => {
  for (const theme of COLOR_THEMES) {
    for (const scheme of ['light', 'dark'] as const) {
      it(`${theme} ${scheme} meets AA for text, edges and focus`, () => {
        const palette = PALETTES[theme][scheme]
        const failures = pairs()
          .map(([fg, bg, min]) => ({ fg, bg, min, ratio: contrast(palette[fg], palette[bg]) }))
          .filter((pair) => pair.ratio < pair.min)
          .map((pair) => `${pair.fg} on ${pair.bg}: ${pair.ratio.toFixed(2)} < ${pair.min}`)
        expect(failures).toEqual([])
      })
    }
  }
})
