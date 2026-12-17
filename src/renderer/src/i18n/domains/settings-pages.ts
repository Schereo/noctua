// Settings pages (General, Accounts, Owl, Mail, Calendar, Privacy & security,
// Help): page titles, group headings, row labels and their one-line descriptions.
export const SETTINGS_PAGE_STRINGS = {
  // ── Frame: page list, search, expert switch ──
  setBackToMail: { en: 'Back to email', de: 'Zurück zu den E-Mails' },
  setSearch: { en: 'Search settings', de: 'Einstellungen durchsuchen' },
  setSearchResults: { en: 'Search results', de: 'Suchergebnisse' },
  setSearchNone: {
    en: 'No setting matches. Try another word.',
    de: 'Keine Einstellung passt. Versuch ein anderes Wort.'
  },
  setExpertTag: { en: 'Expert', de: 'Experte' },
  setExpertOnNote: {
    en: 'Expert settings are shown.',
    de: 'Experten-Einstellungen sind sichtbar.'
  },
  setTurnOff: { en: 'Hide', de: 'Ausblenden' },
  setGeneral: { en: 'General', de: 'Allgemein' },
  setOwl: { en: 'Owl', de: 'Eule' },
  setMail: { en: 'Email', de: 'E-Mail' },
  setCalendar: { en: 'Calendar', de: 'Kalender' },
  setHelp: { en: 'Help', de: 'Hilfe' },

  // ── Shared row actions ──
  setChange: { en: 'Change', de: 'Ändern' },
  setEdit: { en: 'Edit', de: 'Bearbeiten' },
  setDone: { en: 'Done', de: 'Fertig' },
  setReplace: { en: 'Replace', de: 'Ersetzen' },
  setRetry: { en: 'Try again', de: 'Erneut versuchen' },
  setShow: { en: 'Show', de: 'Anzeigen' },
  setTest: { en: 'Test', de: 'Testen' },
  setChecking: { en: 'Checking…', de: 'Prüfe …' },

  // ── General ──
  setGeneralSub: {
    en: 'Language, how Noctua looks, updates and the keyboard.',
    de: 'Sprache, Aussehen, Updates und Tastatur.'
  },
  setLanguageHead: { en: 'Language', de: 'Sprache' },
  setLanguage: { en: 'Language', de: 'Sprache' },
  setModeSystem: { en: 'Like the Mac', de: 'Wie der Mac' },
  setPaneWidths: { en: 'Column widths', de: 'Spaltenbreiten' },
  setPaneWidthsDesc: {
    en: 'Put the list and owl columns back to their standard width.',
    de: 'Liste und Eulen-Spalte wieder auf Standardbreite setzen.'
  },
  setAutoUpdate: { en: 'Check for updates', de: 'Nach Updates suchen' },
  setAutoUpdateDesc: {
    en: 'Once a day. Nothing installs without you.',
    de: 'Einmal am Tag. Installiert wird nur, wenn du es willst.'
  },
  setAutoUpdateLocalOnly: {
    en: 'Off while “Local only” is on.',
    de: 'Aus, solange „Nur lokal“ an ist.'
  },
  setVersion: { en: 'Version {v}', de: 'Version {v}' },
  setVersionUnknown: { en: 'Version', de: 'Version' },
  setUpdatePrivacy: {
    en: 'The check only sends the version number.',
    de: 'Die Prüfung sendet nur die Versionsnummer.'
  },
  setCheckNow: { en: 'Check now', de: 'Jetzt prüfen' },
  setSingleKeysDesc: {
    en: 'Act on an email with one key, like e to archive. Turn off if you type by mistake.',
    de: 'Mit einer Taste handeln, z. B. e zum Ablegen. Aus, wenn du dich oft vertippst.'
  },
  setExpertHead: { en: 'Expert settings', de: 'Experten-Einstellungen' },
  setExpertLabel: { en: 'Show expert settings', de: 'Experten-Einstellungen zeigen' },
  setExpertDesc: {
    en: 'Models, providers, keys, network and diagnostics. Most people never need them.',
    de: 'Modelle, Anbieter, Schlüssel, Netzwerk und Diagnose. Die meisten brauchen das nie.'
  },

  // ── Accounts ──
  setAccountsPageSub: {
    en: 'Your addresses with their color, signature and writing style.',
    de: 'Deine Adressen mit Farbe, Signatur und Schreibstil.'
  },
  setNoAccounts: { en: 'No account connected yet.', de: 'Noch kein Konto verbunden.' },
  setAddAccount: { en: 'Add account', de: 'Konto hinzufügen' },
  setAddAccountDesc: {
    en: 'Gmail, Outlook, iCloud or any IMAP address.',
    de: 'Gmail, Outlook, iCloud oder jede IMAP-Adresse.'
  },
  setSynced: { en: 'Up to date', de: 'Aktuell' },
  setSignature: { en: 'Signature', de: 'Signatur' },
  setSignatureNone: { en: 'No signature yet', de: 'Noch keine Signatur' },
  setSyncRangeDesc: {
    en: 'How far back emails are kept on this Mac.',
    de: 'Wie weit zurück E-Mails auf diesem Mac liegen.'
  },
  setSignIn: { en: 'Sign-in', de: 'Anmeldung' },
  setSignInDesc: {
    en: 'Change the password or app password for this address.',
    de: 'Passwort oder App-Passwort dieser Adresse ändern.'
  },
  setSignInFailedDesc: {
    en: 'The server refused the sign-in. Enter the password again.',
    de: 'Der Server hat die Anmeldung abgelehnt. Gib das Passwort erneut ein.'
  },
  setDisconnect: { en: 'Disconnect', de: 'Trennen' },
  setDisconnectDesc: {
    en: 'Removes the account and its emails from this Mac. They stay on the server.',
    de: 'Entfernt Konto und E-Mails von diesem Mac. Auf dem Server bleibt alles.'
  },
  setLearnStyle: { en: 'Learn my writing style', de: 'Meinen Schreibstil lernen' },
  setStyleLearned: {
    en: 'Learned from {n} replies, {when}.',
    de: 'Aus {n} Antworten gelernt, {when}.'
  },
  setStyleRulesDesc: {
    en: 'Plain words the owl always follows, like “keep it short”.',
    de: 'Klare Ansagen, an die sich die Eule hält, z. B. „fasse dich kurz“.'
  },
  setStyleRelearn: { en: 'Relearn style', de: 'Stil neu lernen' },
  setStyleRelearnDesc: {
    en: 'Read your sent emails again, or see a sample reply in your style.',
    de: 'Gesendete E-Mails neu lesen oder eine Beispielantwort in deinem Stil sehen.'
  },
  setSampleReply: { en: 'Sample reply', de: 'Beispielantwort' },
  setRelearnNow: { en: 'Relearn now', de: 'Jetzt neu lernen' },

  // ── Owl ──
  setOwlSub: {
    en: 'What the owl does for you, and where it thinks.',
    de: 'Was die Eule für dich tut und wo sie denkt.'
  },
  setOwlOffTitle: { en: 'The owl is off', de: 'Die Eule ist aus' },
  setOwlOffDetail: {
    en: 'No sorting, drafts or reminders. Dictation still works.',
    de: 'Kein Sortieren, keine Entwürfe, keine Erinnerungen. Diktieren geht weiter.'
  },
  setOwlWorkingLocal: { en: 'Working on this Mac', de: 'Läuft auf diesem Mac' },
  setOwlWorkingCloud: { en: 'Working in the cloud', de: 'Läuft in der Cloud' },
  setOwlNeedsKey: { en: 'Needs an OpenRouter key', de: 'Braucht einen OpenRouter-Schlüssel' },
  setOwlBlocked: { en: 'Not set up yet', de: 'Noch nicht eingerichtet' },
  setOwlDown: { en: 'Can’t reach {names}', de: '{names} nicht erreichbar' },
  setOwlSortsWrites: {
    en: '{who} sorts and writes with {model}.',
    de: '{who} sortiert und schreibt mit {model}.'
  },
  setOwlSortsAndWrites: {
    en: '{who}: sorts with {sort}, writes with {write}.',
    de: '{who}: sortiert mit {sort}, schreibt mit {write}.'
  },
  setOwlWhereHead: { en: 'Where it thinks', de: 'Wo sie denkt' },
  setOwlWhere: { en: 'The owl', de: 'Die Eule' },
  setOwlWhere_off: {
    en: 'Off. Noctua works as a plain email app.',
    de: 'Aus. Noctua ist dann ein reines E-Mail-Programm.'
  },
  setOwlWhere_local: {
    en: 'Your emails never leave this Mac.',
    de: 'Deine E-Mails verlassen diesen Mac nie.'
  },
  setOwlWhere_cloud: {
    en: 'Faster and smarter. Emails go to OpenRouter to be sorted and answered.',
    de: 'Schneller und klüger. E-Mails gehen zum Sortieren und Schreiben an OpenRouter.'
  },
  setOwlOff: { en: 'Off', de: 'Aus' },
  setOwlLocal: { en: 'On this Mac', de: 'Auf diesem Mac' },
  setOwlCloud: { en: 'In the cloud', de: 'In der Cloud' },
  setNoLocalServer: {
    en: 'No local model server found. Start Ollama or LM Studio and try again.',
    de: 'Kein lokaler Modellserver gefunden. Starte Ollama oder LM Studio und versuch es erneut.'
  },
  setNoLocalModel: {
    en: 'The server has no chat model yet. Download one in Ollama or LM Studio.',
    de: 'Der Server hat noch kein Chat-Modell. Lade eins in Ollama oder LM Studio.'
  },
  setCloudLocalOnly: {
    en: '“Local only” is on, so the cloud is blocked. Turn it off in Privacy & security.',
    de: '„Nur lokal“ ist an, die Cloud ist also gesperrt. Ausschalten unter Datenschutz & Sicherheit.'
  },
  setServerLocal: { en: 'Server: {name}', de: 'Server: {name}' },
  setServerLocalDesc: { en: 'Found at {host}', de: 'Gefunden unter {host}' },
  setOrKey: { en: 'OpenRouter key', de: 'OpenRouter-Schlüssel' },
  setOrKeySaved: { en: 'Saved in the keychain.', de: 'Im Schlüsselbund gespeichert.' },
  setOrKeyDesc: {
    en: 'Paste your key from openrouter.ai. It stays in the keychain.',
    de: 'Füge deinen Schlüssel von openrouter.ai ein. Er bleibt im Schlüsselbund.'
  },
  setOwlDoesHead: { en: 'What it does', de: 'Was sie tut' },
  setOwlAlwaysOn: {
    en: 'Always on: sorting the inbox and spotting events.',
    de: 'Immer an: Posteingang sortieren und Termine erkennen.'
  },
  setTasksAuto: { en: 'Make tasks from emails', de: 'Aufgaben aus E-Mails anlegen' },
  setTasksAutoDesc: {
    en: 'When someone asks you to do something.',
    de: 'Wenn dich jemand um etwas bittet.'
  },
  setFollowups: { en: 'Follow-up reminders', de: 'Nachfass-Erinnerungen' },
  setFollowupsDesc: {
    en: 'Reminds you when a reply you are waiting for doesn’t come.',
    de: 'Erinnert dich, wenn eine erwartete Antwort ausbleibt.'
  },
  setRemindAfter: { en: 'Remind me after', de: 'Erinnern nach' },
  setDraftCalendar: { en: 'Use my calendar in drafts', de: 'Kalender in Entwürfen nutzen' },
  setDraftCalendarDesc: {
    en: 'Suggest free times when an email asks for a meeting.',
    de: 'Freie Zeiten vorschlagen, wenn eine E-Mail nach einem Termin fragt.'
  },
  setDictationHead: { en: 'Dictation', de: 'Diktieren' },
  setDictation: { en: 'Dictation (⌘D)', de: 'Diktieren (⌘D)' },
  setDictationApple: { en: 'Apple, on this Mac', de: 'Apple, auf diesem Mac' },
  setDictationAppleDesc: {
    en: 'Speech recognition built into macOS. Nothing leaves this Mac.',
    de: 'Spracherkennung von macOS. Nichts verlässt diesen Mac.'
  },
  setDictationProviderDesc: {
    en: 'Your voice is sent to this provider to be written down.',
    de: 'Deine Stimme geht zum Aufschreiben an diesen Anbieter.'
  },
  setDictationBlocked: {
    en: 'This choice can’t transcribe right now. Pick another.',
    de: 'Diese Wahl kann gerade nicht aufschreiben. Wähle eine andere.'
  },
  setProvidersHead: { en: 'Providers', de: 'Anbieter' },
  taskBlockedOff: {
    en: 'The owl is switched off, so this task is paused.',
    de: 'Die Eule ist ausgeschaltet, diese Aufgabe ruht also.'
  },
  setModelsHead: { en: 'Models', de: 'Modelle' },
  setModelSort: { en: 'Sorting', de: 'Sortieren' },
  setModelSortDesc: {
    en: 'Reads every new email. A small, fast model is enough.',
    de: 'Liest jede neue E-Mail. Ein kleines, schnelles Modell reicht.'
  },
  setModelWrite: { en: 'Writing', de: 'Schreiben' },
  setModelWriteDesc: {
    en: 'Drafts replies. A larger model writes better.',
    de: 'Schreibt Antworten. Ein größeres Modell schreibt besser.'
  },
  setModelDecision: { en: 'Decisions', de: 'Entscheidungen' },
  setModelDecisionDesc: {
    en: 'Answers yes-or-no questions while sorting.',
    de: 'Beantwortet Ja-Nein-Fragen beim Sortieren.'
  },
  setModelDictationHead: { en: 'Dictation model', de: 'Diktiermodell' },
  setFineTuningHead: { en: 'Fine-tuning', de: 'Feineinstellungen' },
  setZdr: { en: 'Zero data retention only', de: 'Nur ohne Datenspeicherung' },
  setZdrDesc: {
    en: 'Use only OpenRouter providers that keep nothing.',
    de: 'Nur OpenRouter-Anbieter nutzen, die nichts speichern.'
  },
  setLocalThinking: { en: 'Let local models think', de: 'Lokale Modelle nachdenken lassen' },
  setLocalThinkingDesc: {
    en: 'Better drafts from reasoning models, but slower.',
    de: 'Bessere Entwürfe mit Denkmodellen, aber langsamer.'
  },
  setSearchModel: { en: 'Search model', de: 'Suchmodell' },

  // ── Mail ──
  setMailSub: {
    en: 'How the inbox looks, junk and the owl’s rules.',
    de: 'Wie der Posteingang aussieht, Spam und die Regeln der Eule.'
  },
  setInboxHead: { en: 'Inbox', de: 'Posteingang' },
  setShowFoldersDesc: {
    en: 'Show every folder in the sidebar instead of one inbox for all accounts.',
    de: 'Alle Ordner in der Seitenleiste statt eines Posteingangs für alle Konten.'
  },
  setAutoJunk: { en: 'Move junk automatically', de: 'Spam automatisch verschieben' },
  setAutoJunkDesc: {
    en: 'The owl moves clear junk to the Spam folder.',
    de: 'Die Eule verschiebt eindeutigen Spam in den Spam-Ordner.'
  },
  setRulesDesc: {
    en: 'Tell the owl in plain words where certain emails go.',
    de: 'Sag der Eule in eigenen Worten, wohin bestimmte E-Mails gehören.'
  },

  // ── Calendar ──
  setCalendarSub: {
    en: 'Calendars, address books, tasks and invitations.',
    de: 'Kalender, Adressbücher, Aufgaben und Einladungen.'
  },
  setCalendarsHead: { en: 'Calendars and contacts', de: 'Kalender und Kontakte' },

  // ── Privacy & security ──
  setPrivacyPageSub: {
    en: 'What leaves this Mac, encryption and the app lock.',
    de: 'Was diesen Mac verlässt, Verschlüsselung und App-Sperre.'
  },
  setLocalOnlyHead: { en: 'Network', de: 'Netzwerk' },
  setLocalOnly: { en: 'Local only', de: 'Nur lokal' },
  setLocalOnlyDesc: {
    en: 'Nothing but your mail servers. No cloud AI, no update check.',
    de: 'Nur deine Mailserver. Keine Cloud-KI, keine Update-Prüfung.'
  },
  setEmailsHead: { en: 'Emails', de: 'E-Mails' },
  setBlockImages: { en: 'Block remote images', de: 'Externe Bilder blockieren' },
  setBlockImagesDesc: {
    en: 'Senders can’t see when you open their email.',
    de: 'Absender sehen nicht, wann du ihre E-Mail öffnest.'
  },
  setVerifiedOnly: {
    en: 'Allow images from verified senders',
    de: 'Bilder von geprüften Absendern erlauben'
  },
  setVerifiedOnlyDesc: {
    en: 'Only when the sender’s address is confirmed.',
    de: 'Nur wenn die Absenderadresse bestätigt ist.'
  },
  setLinkTracking: { en: 'Remove link tracking', de: 'Link-Tracking entfernen' },
  setLinkTrackingDesc: {
    en: 'Strips tracking codes from links before you open them.',
    de: 'Entfernt Tracking-Codes aus Links, bevor du sie öffnest.'
  },
  setHideNotify: {
    en: 'Hide emails in notifications',
    de: 'E-Mails in Mitteilungen verbergen'
  },
  setHideNotifyDesc: {
    en: 'Show only the sender, not the subject or text.',
    de: 'Nur den Absender zeigen, nicht Betreff oder Text.'
  },
  setLockHead: { en: 'App lock', de: 'App-Sperre' },
  setSmime: { en: 'S/MIME certificates', de: 'S/MIME-Zertifikate' },
  setConnectionsHead: { en: 'Connections', de: 'Verbindungen' },

  // ── Help ──
  setHelpSub: {
    en: 'Keyboard shortcuts, reporting a problem and diagnostics.',
    de: 'Tastenkürzel, Problem melden und Diagnose.'
  },
  setHelpHead: { en: 'Help', de: 'Hilfe' },
  setShortcuts: { en: 'Keyboard shortcuts', de: 'Tastenkürzel' },
  setShortcutsDesc: {
    en: 'Every key at a glance. Press ? anywhere.',
    de: 'Alle Tasten auf einen Blick. Drück überall ?.'
  },
  setReport: { en: 'Report…', de: 'Melden …' }
} as const
