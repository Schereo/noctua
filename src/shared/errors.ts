/**
 * Intentional, user-readable error message safe to forward across IPC boundaries.
 * Internal errors (SQLite, filesystem, stack traces) must not extend `UserError`
 * so `sanitizeIpcError` redacts them before they reach the renderer.
 *
 * `message` is the German text (the app's default language). Pass `en` as well
 * so a person using the English UI reads the reason in English; the IPC
 * boundary picks the text for the current UI language.
 */
export class UserError extends Error {
  readonly en: string | undefined

  constructor(message: string, en?: string) {
    super(message)
    this.name = 'UserError'
    this.en = en
  }

  /** The message in the given UI language (German when no English text exists). */
  textFor(lang: UiLang): string {
    return lang === 'en' && this.en ? this.en : this.message
  }
}

export type UiLang = 'de' | 'en'
