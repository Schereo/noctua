import type { UiLang } from '@shared/errors'
import { UserError } from '@shared/errors'
import { getSetting } from './db'

/** The UI language for texts the main process shows; German unless English was chosen. */
export function uiLanguage(): UiLang {
  try {
    return getSetting('ui.language') === 'en' ? 'en' : 'de'
  } catch {
    // Database not open yet (early startup, tests)
    return 'de'
  }
}

/**
 * Text for an error that reaches the person outside an IPC answer (for
 * example in a push event): a UserError in the UI language, anything else
 * with its own message, as before.
 */
export function errorText(error: unknown): string {
  if (error instanceof UserError) return error.textFor(uiLanguage())
  return error instanceof Error ? error.message : String(error)
}
