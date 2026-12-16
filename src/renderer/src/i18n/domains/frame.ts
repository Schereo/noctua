// App frame (top bar, sidebar, command bar, search overlay) and appearance.

export const FRAME_STRINGS = {
  frameSidebarToggle: { en: 'Show or hide the sidebar', de: 'Seitenleiste ein- oder ausblenden' },
  frameSearch: {
    en: 'Search email, ask the owl, run a command',
    de: 'E-Mails suchen, die Eule fragen, Befehle ausführen'
  },
  frameViewsAria: { en: 'Views and folders', de: 'Ansichten und Ordner' },
  frameNewEmail: { en: 'New email', de: 'Neue E-Mail' },
  frameInbox: { en: 'Inbox', de: 'Posteingang' },
  frameNeedsYou: { en: 'Needs you', de: 'Braucht dich' },
  frameWaiting: { en: 'Waiting', de: 'Ausstehend' },
  frameTasks: { en: 'Tasks', de: 'Aufgaben' },
  frameCalendar: { en: 'Calendar', de: 'Kalender' },
  frameAskOwl: { en: 'Ask the owl', de: 'Die Eule fragen' },
  frameSettings: { en: 'Settings', de: 'Einstellungen' },
  frameShowFolders: { en: 'Show folders', de: 'Ordner anzeigen' },
  frameHideFolders: { en: 'Hide folders', de: 'Ordner ausblenden' },
  frameAllAccounts: { en: 'All accounts', de: 'Alle Konten' },
  frameUnread: { en: '{n} unread', de: '{n} ungelesen' },
  frameKeyHint: { en: '{label} ({key})', de: '{label} ({key})' },
  rowUnread: { en: 'Unread', de: 'Ungelesen' },
  rowFlagged: { en: 'Flagged', de: 'Markiert' },
  rowAttachment: { en: 'Has attachment', de: 'Mit Anhang' },
  rowOwlSummary: { en: 'Owl summary', de: 'Zusammenfassung der Eule' },

  // ── Search overlay (/ and ⌘K) ──
  searchMailSection: { en: 'Email', de: 'E-Mails' },
  searchAskSection: { en: 'Ask the owl', de: 'Die Eule fragen' },
  searchAskRow: { en: 'Ask the owl: “{q}”', de: 'Die Eule fragen: „{q}“' },
  searchSearching: { en: 'Searching…', de: 'Sucht…' },
  searchNoMail: { en: 'No email matches.', de: 'Keine passende E-Mail.' },
  searchFooterOpen: { en: 'open', de: 'öffnen' },
  searchFooterAsk: { en: 'ask the owl', de: 'Eule fragen' },
  searchFooterMove: { en: 'move', de: 'wählen' },
  searchFooterDictate: { en: 'dictate', de: 'diktieren' },

  // ── Appearance ──
  appearanceIntro: {
    en: 'One layout, your colors. Every theme meets WCAG AA contrast, in light and in dark.',
    de: 'Ein Layout, deine Farben. Jedes Farbschema erfüllt den WCAG-AA-Kontrast, hell wie dunkel.'
  },
  themePickHead: { en: 'Theme', de: 'Farbschema' },
  themeNoctua: { en: 'Noctua', de: 'Noctua' },
  themeNoctuaDesc: { en: 'Clean white, one blue accent', de: 'Klares Weiß, ein blauer Akzent' },
  themePaper: { en: 'Letterpress', de: 'Letterpress' },
  themePaperDesc: {
    en: 'Warm paper, square corners, serif email text',
    de: 'Warmes Papier, eckige Kanten, Serifenschrift für E-Mails'
  },
  themeNord: { en: 'Nord', de: 'Nord' },
  themeNordDesc: { en: 'Cool arctic blues', de: 'Kühles arktisches Blau' },
  themeCatppuccin: { en: 'Catppuccin', de: 'Catppuccin' },
  themeCatppuccinDesc: { en: 'Soft pastels', de: 'Sanfte Pastelltöne' },
  themeContrast: { en: 'High contrast', de: 'Hoher Kontrast' },
  themeContrastDesc: {
    en: 'Black and white, strongest edges',
    de: 'Schwarz und Weiß, kräftigste Kanten'
  },
  modeHead: { en: 'Light or dark', de: 'Hell oder dunkel' },
  modeLight: { en: 'Light', de: 'Hell' },
  modeDark: { en: 'Dark', de: 'Dunkel' },
  modeSystem: { en: 'System', de: 'System' },
  densityHead: { en: 'Email list', de: 'E-Mail-Liste' },
  densityComfortable: { en: 'Comfortable', de: 'Komfortabel' },
  densityCompact: { en: 'Compact', de: 'Kompakt' },
  densityHint: {
    en: 'Comfortable shows the owl’s one-line summary under each email.',
    de: 'Komfortabel zeigt unter jeder E-Mail die Zusammenfassung der Eule in einer Zeile.'
  },
  appearanceMore: { en: 'More in Settings', de: 'Mehr in den Einstellungen' },

  // Owl bar in every composer: only the owl reads it, nothing in it is sent
  owlBarLabel: { en: 'Only the owl reads this', de: 'Nur die Eule liest das' },
  owlBarPlaceholder: {
    en: 'Tell the owl what to write',
    de: 'Sag der Eule, was sie schreiben soll'
  },
  owlBarPlaceholderNarrow: {
    en: 'Tell the owl what to write. Only the owl reads this',
    de: 'Sag der Eule, was sie schreiben soll. Nur die Eule liest das'
  },
  owlBarAria: {
    en: 'Note for the owl, never sent',
    de: 'Notiz für die Eule, wird nie gesendet'
  },
  owlBarAsk: { en: 'Ask the owl', de: 'Eule fragen' },
  owlBarAskPolish: {
    en: 'Ask the owl. With no note, the owl polishes your text',
    de: 'Eule fragen. Ohne Notiz glättet die Eule deinen Text'
  },
  owlBarNeedsText: {
    en: 'Write a note for the owl or some text first',
    de: 'Schreib zuerst eine Notiz für die Eule oder etwas Text'
  },
  owlBarSpeak: { en: 'Speak to the owl', de: 'Mit der Eule sprechen' },
  owlWroteReply: {
    en: 'The owl wrote the reply below',
    de: 'Die Eule hat die Antwort unten geschrieben'
  },
  owlWroteEmail: {
    en: 'The owl wrote the email below',
    de: 'Die Eule hat die E-Mail unten geschrieben'
  },
  owlWroteNudge: {
    en: 'The owl wrote the nudge below',
    de: 'Die Eule hat den Stups unten geschrieben'
  },
  owlUndo: { en: 'Undo', de: 'Rückgängig' },
  owlTryAgain: { en: 'Try again', de: 'Noch einmal' },
  owlNoteUnused: {
    en: 'Your note to the owl is not used yet',
    de: 'Deine Notiz an die Eule ist noch nicht verwendet'
  }
} as const
