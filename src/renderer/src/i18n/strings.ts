// String table of the app, English and German.
// Placeholders in {braces} are replaced by t().

import { CALENDAR_STRINGS } from './domains/calendar'
import { FRAME_STRINGS } from './domains/frame'
import { INVITATION_STRINGS } from './domains/invitations'
import { MAIL_STRINGS } from './domains/mail'
import { ONBOARDING_STRINGS } from './domains/onboarding'
import { ORGANIZER_TOOL_STRINGS } from './domains/organizer-tools'
import { OWL_STRINGS } from './domains/owl'
import { SECURITY_STRINGS } from './domains/security'
import { SETTINGS_STRINGS } from './domains/settings'
import { SETTINGS_PAGE_STRINGS } from './domains/settings-pages'
import { TECH_STRINGS } from './domains/tech'

export type Lang = 'de' | 'en'

const table = {
  ...MAIL_STRINGS,
  ...CALENDAR_STRINGS,
  ...INVITATION_STRINGS,
  ...ORGANIZER_TOOL_STRINGS,
  ...OWL_STRINGS,
  ...ONBOARDING_STRINGS,
  ...SETTINGS_STRINGS,
  ...SETTINGS_PAGE_STRINGS,
  ...TECH_STRINGS,
  ...SECURITY_STRINGS,
  ...FRAME_STRINGS
} as const

export type StringKey = keyof typeof table
export const STRINGS: Record<StringKey, { en: string; de: string }> = table
