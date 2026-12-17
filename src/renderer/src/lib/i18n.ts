import { create } from 'zustand'
import { invoke } from '@renderer/lib/ipc'
import { STRINGS, type Lang, type StringKey } from '@renderer/i18n/strings'

interface I18nState {
  lang: Lang
  setLang: (lang: Lang) => void
}

export const useI18n = create<I18nState>((set) => ({
  lang: 'de',
  setLang: (lang) => {
    set({ lang })
    void invoke('settings:set', { key: 'ui.language', value: lang })
  }
}))

/** Keeps <html lang> in step with the UI language so screen readers pick the right voice. */
function syncDocumentLang(lang: Lang): void {
  if (typeof document !== 'undefined') document.documentElement.lang = lang
}
syncDocumentLang(useI18n.getState().lang)
useI18n.subscribe((s) => syncDocumentLang(s.lang))

/**
 * Applies the remembered UI language. `prefetched` comes from the startup
 * batch read (`settings:getMany`); without it the key is fetched on its own.
 * The default ('de') stays untouched for missing/foreign values.
 */
export function applyStartupLanguage(prefetched?: string | null): boolean {
  if (prefetched === 'en' || prefetched === 'de') {
    if (useI18n.getState().lang !== prefetched) useI18n.setState({ lang: prefetched })
    return true
  }
  return false
}

export function initLanguage(prefetched?: string | null): void {
  if (applyStartupLanguage(prefetched)) return
  void invoke('settings:get', { key: 'ui.language' }).then((r) => {
    applyStartupLanguage(r.value)
  })
}

/** Translates a key; {placeholders} are replaced. */
export function t(key: StringKey, vars?: Record<string, string | number>): string {
  const lang = useI18n.getState().lang
  let s: string = STRINGS[key][lang]
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
  }
  return s
}

/** Hook variant: subscribes to language changes. */
export function useT(): typeof t {
  useI18n((s) => s.lang)
  return t
}

/** Date line in the masthead: Tue, 7 July 2026 / Di., 7. Juli 2026 */
export function mastheadDate(lang: Lang, now = new Date()): string {
  const s = now.toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })
  return s
}

/** Relative time for list rows: 09:41 today, otherwise weekday/date. */
export function rowTime(lang: Lang, ts: number | null): string {
  if (!ts) return ''
  const d = new Date(ts)
  const now = new Date()
  const sameDay = d.toDateString() === now.toDateString()
  if (sameDay) {
    return d.toLocaleTimeString(lang === 'de' ? 'de-DE' : 'en-GB', {
      hour: '2-digit',
      minute: '2-digit'
    })
  }
  const days = (now.getTime() - d.getTime()) / 86_400_000
  if (days < 6) {
    return d.toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', { weekday: 'short' })
  }
  return d.toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'short' })
}

/**
 * When a message arrived, for its header: "Today at 14:05", "Yesterday at
 * 03:57", "Tuesday at 09:12", then the date ("12 Dec 2026 at 09:12").
 */
export function messageTime(lang: Lang, ts: number | null, now: Date = new Date()): string {
  if (!ts) return ''
  const locale = lang === 'de' ? 'de-DE' : 'en-GB'
  const d = new Date(ts)
  const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
  const at = lang === 'de' ? 'um' : 'at'
  const startOfDay = (x: Date): number =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const daysAgo = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000)
  if (daysAgo === 0) return `${lang === 'de' ? 'Heute' : 'Today'} ${at} ${time}`
  if (daysAgo === 1) return `${lang === 'de' ? 'Gestern' : 'Yesterday'} ${at} ${time}`
  if (daysAgo > 1 && daysAgo < 7) {
    return `${d.toLocaleDateString(locale, { weekday: 'long' })} ${at} ${time}`
  }
  const date = d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
  return `${date} ${at} ${time}`
}

export interface DueLabel {
  text: string
  /** past: overdue · soon: today or tomorrow · later */
  when: 'past' | 'soon' | 'later'
}

/**
 * Due date in words: "Today", "Tomorrow", "Wed", "16 Dec" (with the year when
 * it differs). Text that is not an ISO date is shown as it is.
 */
export function dueLabel(lang: Lang, due: string, now: Date = new Date()): DueLabel {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(due)
  if (!m) return { text: due, when: 'later' }
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const days = Math.round((d.getTime() - today.getTime()) / 86_400_000)
  const de = lang === 'de'
  const locale = de ? 'de-DE' : 'en-GB'
  if (days === 0) return { text: de ? 'Heute' : 'Today', when: 'soon' }
  if (days === 1) return { text: de ? 'Morgen' : 'Tomorrow', when: 'soon' }
  if (days === -1) return { text: de ? 'Gestern' : 'Yesterday', when: 'past' }
  const when = days < 0 ? 'past' : 'later'
  if (days > 1 && days < 7)
    return { text: d.toLocaleDateString(locale, { weekday: 'short' }), when }
  const sameYear = d.getFullYear() === now.getFullYear()
  const text = d.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' })
  })
  return { text, when }
}
