import type { StringKey } from '@renderer/i18n/strings'
import type { SettingsSection } from '@renderer/stores/paper'

// Search over every setting, including rows that are hidden right now (expert
// rows, rows whose parent is off). `id` is the row's data-setting attribute,
// so a result can scroll to it and flash it.

export interface SettingEntry {
  id: string
  page: SettingsSection
  label: StringKey
  desc?: StringKey
  /** extra words people might type, in both languages */
  also?: string
  expert?: boolean
}

export const SETTINGS_INDEX: readonly SettingEntry[] = [
  // General
  { id: 'language', page: 'general', label: 'setLanguage', also: 'sprache english deutsch' },
  { id: 'theme', page: 'general', label: 'themePickHead', also: 'nord catppuccin letterpress' },
  { id: 'mode', page: 'general', label: 'modeHead', also: 'dark light dunkel hell' },
  { id: 'textSize', page: 'general', label: 'textSizeHead', desc: 'textSizeHint', also: 'font' },
  { id: 'density', page: 'general', label: 'densityHead', desc: 'densityHint', also: 'compact' },
  { id: 'paneWidths', page: 'general', label: 'setPaneWidths', expert: true },
  { id: 'autoUpdate', page: 'general', label: 'setAutoUpdate', desc: 'setAutoUpdateDesc' },
  { id: 'version', page: 'general', label: 'setCheckNow', also: 'version update' },
  { id: 'singleKeys', page: 'general', label: 'singleKeysLabel', desc: 'setSingleKeysDesc' },
  { id: 'expert', page: 'general', label: 'setExpertLabel', desc: 'setExpertDesc' },
  // Accounts
  { id: 'accounts', page: 'accounts', label: 'setAddAccount', also: 'imap gmail outlook konto' },
  { id: 'accountColor', page: 'accounts', label: 'accountColor', also: 'colour' },
  { id: 'signature', page: 'accounts', label: 'setSignature' },
  { id: 'style', page: 'accounts', label: 'setLearnStyle', also: 'voice stil tone' },
  { id: 'styleRules', page: 'accounts', label: 'voiceRulesLabel' },
  {
    id: 'styleRelearn',
    page: 'accounts',
    label: 'setStyleRelearn',
    desc: 'setStyleRelearnDesc',
    expert: true
  },
  { id: 'syncRange', page: 'accounts', label: 'syncRangeLabel', expert: true },
  { id: 'credentials', page: 'accounts', label: 'setSignIn', also: 'password passwort' },
  { id: 'disconnect', page: 'accounts', label: 'setDisconnect', also: 'remove delete' },
  // Owl
  { id: 'owlMode', page: 'owl', label: 'setOwlWhere', also: 'ai ki ollama openrouter llm' },
  { id: 'openrouterKey', page: 'owl', label: 'setOrKey', also: 'api key schlüssel' },
  { id: 'tasksAuto', page: 'owl', label: 'setTasksAuto', desc: 'setTasksAutoDesc' },
  { id: 'followups', page: 'owl', label: 'setFollowups', desc: 'setFollowupsDesc' },
  { id: 'followupDays', page: 'owl', label: 'setRemindAfter' },
  { id: 'draftCalendar', page: 'owl', label: 'setDraftCalendar', desc: 'setDraftCalendarDesc' },
  { id: 'dictation', page: 'owl', label: 'setDictation', also: 'voice speech sprache diktat' },
  { id: 'providers', page: 'owl', label: 'setProvidersHead', expert: true },
  { id: 'modelSort', page: 'owl', label: 'setModelSort', desc: 'setModelSortDesc', expert: true },
  {
    id: 'modelWrite',
    page: 'owl',
    label: 'setModelWrite',
    desc: 'setModelWriteDesc',
    expert: true
  },
  {
    id: 'modelDecision',
    page: 'owl',
    label: 'setModelDecision',
    desc: 'setModelDecisionDesc',
    expert: true
  },
  { id: 'modelDictation', page: 'owl', label: 'setModelDictationHead', expert: true },
  { id: 'zdr', page: 'owl', label: 'setZdr', desc: 'setZdrDesc', expert: true },
  {
    id: 'localThinking',
    page: 'owl',
    label: 'setLocalThinking',
    desc: 'setLocalThinkingDesc',
    expert: true
  },
  { id: 'searchModel', page: 'owl', label: 'setSearchModel', expert: true },
  // Mail
  { id: 'showFolders', page: 'mail', label: 'showFoldersLabel', desc: 'setShowFoldersDesc' },
  { id: 'autoJunk', page: 'mail', label: 'setAutoJunk', desc: 'setAutoJunkDesc', also: 'spam' },
  { id: 'rules', page: 'mail', label: 'rulesHead', also: 'filter' },
  // Calendar
  { id: 'calendars', page: 'calendar', label: 'setCalendarsHead', also: 'caldav carddav' },
  { id: 'tasksSync', page: 'calendar', label: 'taskSyncHead' },
  { id: 'invitations', page: 'calendar', label: 'ivSetHead', also: 'meeting termin' },
  // Privacy & security
  { id: 'localOnly', page: 'privacy', label: 'setLocalOnly', desc: 'setLocalOnlyDesc' },
  { id: 'remoteImages', page: 'privacy', label: 'setBlockImages', desc: 'setBlockImagesDesc' },
  { id: 'verifiedOnly', page: 'privacy', label: 'setVerifiedOnly', desc: 'setVerifiedOnlyDesc' },
  { id: 'linkTracking', page: 'privacy', label: 'setLinkTracking', desc: 'setLinkTrackingDesc' },
  { id: 'hideNotify', page: 'privacy', label: 'setHideNotify', desc: 'setHideNotifyDesc' },
  { id: 'pgpKeys', page: 'privacy', label: 'setEncryption', also: 'pgp openpgp key' },
  { id: 'pgp.encryptDefault', page: 'privacy', label: 'pgpEncryptHead' },
  { id: 'pgp.autocrypt', page: 'privacy', label: 'pgpAutocryptHead', expert: true },
  { id: 'pgp.postQuantum', page: 'privacy', label: 'pgpPqHead', expert: true },
  { id: 'pgp.keyLookup', page: 'privacy', label: 'pgpLookupHead', expert: true },
  { id: 'pgp.aiPolicy', page: 'privacy', label: 'pgpAiHead', expert: true },
  { id: 'smime.sign', page: 'privacy', label: 'smimeSignHead', expert: true },
  { id: 'smime', page: 'privacy', label: 'setSmime', also: 'certificate zertifikat', expert: true },
  { id: 'appLock', page: 'privacy', label: 'appLockTogglePassword', also: 'touch id' },
  { id: 'appLockAfter', page: 'privacy', label: 'appLockAfter' },
  { id: 'connections', page: 'privacy', label: 'setConnectionsHead', expert: true },
  // Help
  { id: 'shortcuts', page: 'help', label: 'setShortcuts', also: 'keyboard tastatur' },
  { id: 'report', page: 'help', label: 'reportTitle', also: 'bug error fehler log' },
  { id: 'diagnostics', page: 'help', label: 'diagTitle', also: 'performance', expert: true }
]

/** Lower case without accents, so "Uber" finds "Über". */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/**
 * Settings whose label, description or extra words contain every word of the
 * query. Label matches come first.
 */
export function searchSettings(
  query: string,
  translate: (key: StringKey) => string,
  index: readonly SettingEntry[] = SETTINGS_INDEX
): SettingEntry[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const scored: Array<{ entry: SettingEntry; score: number }> = []
  for (const entry of index) {
    const label = fold(translate(entry.label))
    const text = [label, entry.desc ? fold(translate(entry.desc)) : '', entry.also ?? ''].join(' ')
    if (!words.every((w) => text.includes(w))) continue
    scored.push({ entry, score: words.every((w) => label.includes(w)) ? 0 : 1 })
  }
  return scored.sort((a, b) => a.score - b.score).map((s) => s.entry)
}
