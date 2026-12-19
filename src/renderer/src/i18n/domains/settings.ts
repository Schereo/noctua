export const SETTINGS_STRINGS = {
  // ── Settings ──
  setAccounts: { en: 'Accounts', de: 'Konten' },
  setPrivacy: { en: 'Privacy & security', de: 'Datenschutz & Sicherheit' },
  setEncryption: { en: 'Encryption', de: 'Verschlüsselung' },
  accountName: { en: 'Account name', de: 'Kontoname' },
  accountNamePh: {
    en: 'Account name, e.g. Personal or Europe',
    de: 'Kontoname, z. B. Privat oder Europa'
  },
  accountNameEditHint: {
    en: 'Edit account name · saves automatically',
    de: 'Kontoname bearbeiten · wird automatisch gespeichert'
  },
  accountNameSaving: { en: 'saving…', de: 'speichert…' },
  accountNameSaved: { en: '✓ saved', de: '✓ gespeichert' },
  toastAccountNameRequired: {
    en: 'Please enter a unique account name',
    de: 'Bitte gib einen eindeutigen Kontonamen ein'
  },
  microsoftBrowserNote: {
    en: 'the Microsoft login opens in your browser',
    de: 'die Microsoft-Anmeldung öffnet sich im Browser'
  },
  synced: { en: '✓ synced', de: '✓ synchronisiert' },
  indexing: { en: 'indexing…', de: 'indexiert…' },
  errorState: { en: 'error', de: 'Fehler' },
  disconnect: { en: 'Disconnect', de: 'Trennen' },
  // Second-click confirmation when disconnecting (Design 3b)
  disconnectYes: { en: 'Yes, disconnect', de: 'Ja, trennen' },
  disconnectKeep: { en: 'Keep', de: 'Behalten' },
  // Inline sync error (Design 3b): stored error text + timestamp
  syncFailed: { en: 'sync failed', de: 'Sync fehlgeschlagen' },
  syncNeedsReauth: { en: 'sign-in needed', de: 'Anmeldung nötig' },
  syncNeedsReauthHint: {
    en: 'The server rejected the sign-in — update the password or sign in again.',
    de: 'Der Server hat die Anmeldung abgelehnt – aktualisiere das Passwort oder melde dich erneut an.'
  },
  credReenter: { en: 'Re-enter password', de: 'Passwort neu eingeben' },
  credSignInAgain: { en: 'Sign in again', de: 'Erneut anmelden' },
  credNewPassword: { en: 'New password', de: 'Neues Passwort' },
  credSave: { en: 'Save', de: 'Speichern' },
  credChecking: { en: 'checking···', de: 'wird geprüft···' },
  credCancel: { en: 'Cancel', de: 'Abbrechen' },
  toastCredUpdated: { en: 'Password updated', de: 'Passwort aktualisiert' },
  toastReauthorized: { en: 'Signed in again', de: 'Erneut angemeldet' },
  sinceTime: { en: 'since {time}', de: 'seit {time}' },
  waitingForBrowser: {
    en: 'waiting for the browser sign-in···',
    de: 'wartet auf die Anmeldung im Browser···'
  },
  imapAddrPh: { en: 'address — you@yourdomain.com', de: 'Adresse – du@deinedomain.de' },
  imapHostPh: { en: 'imap host — mail.yourdomain.com', de: 'IMAP-Host – mail.deinedomain.de' },
  imapPassPh: { en: 'password', de: 'Passwort' },
  connect: { en: 'Connect', de: 'Verbinden' },
  imapNote: {
    en: 'port 993 = SSL, others STARTTLS · Proton Bridge: 127.0.0.1, ports 1143/1025',
    de: 'Port 993 = SSL, sonst STARTTLS · Proton Bridge: 127.0.0.1, Ports 1143/1025'
  },
  mailCount: { en: '{n} emails', de: '{n} E-Mails' },
  customModelToggle: { en: 'custom model…', de: 'eigenes Modell…' },
  customModelNote: {
    en: 'The listed models are tried and tested. Any OpenRouter model works too — cost and suitability are then up to you. The test runs a sample email through the scanner prompt.',
    de: 'Die aufgeführten Modelle sind erprobt. Jedes OpenRouter-Modell funktioniert ebenfalls – Kosten und Eignung musst du dann selbst einschätzen. Der Test schickt eine Beispiel-E-Mail durch den Scanner-Prompt.'
  },
  customModelPh: {
    en: 'provider/model — e.g. moonshotai/kimi-k2',
    de: 'anbieter/modell – z. B. moonshotai/kimi-k2'
  },
  customModelTest: { en: 'Test', de: 'Testen' },
  customModelApply: { en: 'Use model', de: 'Übernehmen' },
  customModelOk: { en: '✓ works — {ms} ms · ~{cost}', de: '✓ funktioniert – {ms} ms · ca. {cost}' },
  customModelFailed: { en: 'test failed', de: 'Test fehlgeschlagen' },
  customModelOkShort: { en: '✓ works', de: '✓ funktioniert' },
  customModelHint: { en: 'What to do', de: 'Abhilfe' },
  customModelAnswer: { en: 'Model answer (verbatim)', de: 'Antwort des Modells (wörtlich)' },
  customModelNoAnswer: {
    en: 'The model returned no text at all.',
    de: 'Das Modell hat überhaupt keinen Text geliefert.'
  },
  customModelMeta: {
    en: '{n} attempt(s) · finish: {finish} · reasoning: {reasoning} characters',
    de: '{n} Versuch(e) · finish: {finish} · Denken: {reasoning} Zeichen'
  },
  obSyncingMails: { en: 'Loading emails · {n}', de: 'E-Mails werden geladen · {n}' },
  obSyncNote: {
    en: 'emails keep loading in the background — you can already continue',
    de: 'E-Mails werden im Hintergrund weiter geladen – du kannst schon fortfahren'
  },
  retrain: { en: 'Retrain', de: 'Neu lernen' },
  voiceRulesLabel: { en: 'Your rules for this address', de: 'Deine Regeln für diese Adresse' },
  voiceRulesPh: {
    en: 'e.g. always informal, short sentences, sign off with “Cheers, Tim”',
    de: 'z. B. immer duzen, kurze Sätze, Gruß „Viele Grüße, Tim“'
  },
  previewRunning: { en: 'Writing…', de: 'Schreibt…' },
  voiceRulesSaved: { en: '✓ saved', de: '✓ gespeichert' },
  reading: { en: 'Reading…', de: 'Liest…' },
  replies: { en: '{n} replies', de: '{n} Antworten' },
  updatedToday: { en: 'updated today', de: 'heute aktualisiert' },
  updatedYesterday: { en: 'updated yesterday', de: 'gestern aktualisiert' },
  updatedDaysAgo: { en: 'updated {n} days ago', de: 'vor {n} Tagen aktualisiert' },
  // Honestly failed relearning (Design 3e) — reasons for ok:false
  voiceNoSent: {
    en: 'no sent replies to learn from yet',
    de: 'noch keine gesendeten Antworten zum Lernen'
  },
  voiceBlockedOff: {
    en: 'The owl is switched off. Turn it on under Settings → Owl to learn your style.',
    de: 'Die Eule ist ausgeschaltet. Schalte sie unter Einstellungen → Eule ein, um deinen Stil zu lernen.'
  },
  voiceBlockedNoKey: {
    en: 'writing runs on OpenRouter and no key is stored — add one, or pick another provider for Writing in Settings → Owl',
    de: 'Das Schreiben läuft über OpenRouter und es ist kein Schlüssel hinterlegt – hinterlege einen oder wähle unter Einstellungen → Eule einen anderen Anbieter fürs Schreiben'
  },
  voiceBlockedLocalOnly: {
    en: 'Local only is on and writing uses an external provider — pick a local one in Settings → Owl',
    de: '„Nur lokal“ ist aktiv und das Schreiben nutzt einen externen Anbieter – wähle einen lokalen unter Einstellungen → Eule'
  },
  voiceBlockedNoModel: {
    en: 'no writing model chosen — pick one in Settings → Owl',
    de: 'kein Schreibmodell gewählt – wähle eins unter Einstellungen → Eule'
  },
  voiceBlockedNoProfile: {
    en: 'the writing provider no longer exists — pick one in Settings → Owl',
    de: 'den Schreib-Anbieter gibt es nicht mehr – wähle einen unter Einstellungen → Eule'
  },
  noProfileYet: {
    en: 'Not learned yet. It learns from the replies you send.',
    de: 'Noch nicht gelernt. Er lernt aus den Antworten, die du sendest.'
  },
  intelligence: { en: 'AI', de: 'KI' },
  save: { en: 'Save', de: 'Speichern' },
  orNoKey: {
    en: 'no key yet — scanning & drafting are paused until you add one',
    de: 'noch kein Schlüssel – Scannen & Entwerfen pausieren, bis du einen hinterlegst'
  },
  orSaved: {
    en: '✓ saved · sk-or-•••• — in the macOS keychain, it never leaves this machine',
    de: '✓ gespeichert · sk-or-•••• – im macOS-Schlüsselbund, verlässt diesen Rechner nie'
  },
  modelWrite: { en: 'Model — writing', de: 'Modell – schreiben' },
  toastSttModel: {
    en: 'Dictation now transcribed by {model}',
    de: 'Diktat wird jetzt von {model} transkribiert'
  },
  accountColor: { en: 'Color', de: 'Farbe' },
  // Privacy default flipped (Design 3b): block until the user allows

  // ── AI providers (profiles), task assignment, Local only ──
  profilesHead: { en: 'AI providers', de: 'KI-Anbieter' },
  profilesSub: {
    en: 'OpenRouter or any OpenAI-compatible server — Ollama, LM Studio, vLLM, LiteLLM …',
    de: 'OpenRouter oder jeder OpenAI-kompatible Server – Ollama, LM Studio, vLLM, LiteLLM …'
  },
  profileLocal: { en: 'Local', de: 'Lokal' },
  profileExternal: { en: 'External', de: 'Extern' },
  profileManaged: { en: 'Organization', de: 'Organisation' },
  profileManagedNote: {
    en: 'Provided by your organization: URL, API style and name are fixed. Only the key can be changed.',
    de: 'Von deiner Organisation bereitgestellt: URL, API-Stil und Name sind fest vorgegeben. Nur der Schlüssel lässt sich ändern.'
  },
  profileName: { en: 'Name', de: 'Name' },
  profileUrl: { en: 'Base URL', de: 'Basis-URL' },
  profileStyle: { en: 'API style', de: 'API-Stil' },
  profileStyleChat: { en: 'OpenAI Chat Completions', de: 'OpenAI Chat Completions' },
  profileStyleResponses: { en: 'OpenAI Responses', de: 'OpenAI Responses' },
  profileKey: { en: 'API key', de: 'API-Schlüssel' },
  profileKeyPh: { en: 'optional', de: 'optional' },
  profileKeySaved: {
    en: '✓ saved — type to replace',
    de: '✓ gespeichert – zum Ersetzen einfach tippen'
  },
  profileNoKey: { en: 'no key saved', de: 'kein Schlüssel gespeichert' },
  profileKeyRemove: { en: 'remove key', de: 'Schlüssel entfernen' },
  profileIsLocal: { en: 'Runs locally or on-prem', de: 'Läuft lokal oder im eigenen Netzwerk' },
  profileIsLocalNote: {
    en: 'Counts as local for “Local only”. Suggested from the address — you decide.',
    de: 'Zählt bei „Nur lokal“ als lokal. Vorschlag anhand der Adresse – du entscheidest.'
  },
  profileTest: { en: 'Test connection', de: 'Verbindung testen' },
  profileTestOk: {
    en: '✓ connected — {n} models · {ms} ms',
    de: '✓ verbunden – {n} Modelle · {ms} ms'
  },
  profileAdd: { en: '+ add provider', de: '+ Anbieter hinzufügen' },
  profileEdit: { en: 'edit', de: 'bearbeiten' },
  profileClose: { en: 'close', de: 'schließen' },
  profileDelete: { en: 'delete provider', de: 'Anbieter löschen' },
  profileBlockedLocalOnly: { en: 'blocked — Local only', de: 'gesperrt (Nur lokal)' },
  toastProfileSaved: { en: '✓ {name} saved', de: '✓ {name} gespeichert' },
  taskProvider: { en: 'Provider', de: 'Anbieter' },
  taskBlockedLocalOnly: {
    en: 'External provider — paused while Local only is on. Pick a local one.',
    de: 'Externer Anbieter – pausiert, solange „Nur lokal“ aktiv ist. Wähle einen lokalen.'
  },
  taskBlockedNoKey: {
    en: 'No key yet — this task is paused until you add one.',
    de: 'Noch kein Schlüssel – diese Aufgabe ist pausiert, bis du einen hinterlegst.'
  },
  taskBlockedNoModel: {
    en: 'No model chosen yet — pick one below.',
    de: 'Noch kein Modell gewählt – wähle unten eins aus.'
  },
  taskBlockedNoProfile: {
    en: 'This provider no longer exists — pick another.',
    de: 'Diesen Anbieter gibt es nicht mehr – wähle einen anderen.'
  },
  sttProviderApple: {
    en: 'Apple speech recognition — on this Mac',
    de: 'Apple-Spracherkennung – auf diesem Mac'
  },
  taskAppleNote: {
    en: 'Runs on this Mac — no model, no key, no cost.',
    de: 'Läuft auf diesem Mac – ohne Modell, ohne Schlüssel, ohne Kosten.'
  },
  toastTaskProfile: { en: 'Now using {name}', de: 'Verwendet jetzt {name}' },
  modelsFrom: { en: 'models from {name}', de: 'Modelle von {name}' },
  modelListSkipped: {
    en: 'Local only: the model list is not fetched automatically.',
    de: 'Nur lokal: Die Modellliste wird nicht automatisch abgerufen.'
  },
  modelListLoad: { en: 'Load model list', de: 'Modellliste laden' },
  modelPick: { en: 'choose a model…', de: 'Modell wählen…' },
  modelFreeText: { en: 'or type a model id…', de: 'oder Modell-ID eingeben…' },
  localOnlyHead: { en: 'Local only', de: 'Nur lokal' },
  localOnlyLabel: {
    en: 'Keep AI and lookups on this device',
    de: 'KI und abrufe nur auf diesem Gerät'
  },
  localOnlyNote: {
    en: 'AI uses only providers marked local. Nothing is fetched automatically from the internet: no update check, no model catalog, no search-model download, no remote images. Your mail servers and sign-in are not affected.',
    de: 'Die KI nutzt nur Anbieter, die als lokal markiert sind. Aus dem Internet wird nichts automatisch geladen: keine Update-Prüfung, kein Modellkatalog, kein Download des Suchmodells, keine externen Bilder. Deine Mailserver und die Anmeldung sind davon nicht betroffen.'
  },
  localOnlyBadge: { en: 'Local only', de: 'Nur lokal' },
  aiStatusLocal: { en: 'Local AI', de: 'Lokale KI' },
  aiStatusCloud: { en: 'Cloud AI: {names}', de: 'Cloud-KI: {names}' },
  aiStatusOff: { en: 'AI off', de: 'KI aus' },
  aiStatusReady: { en: 'ready', de: 'bereit' },
  aiStatusChecking: { en: 'checking…', de: 'prüfe …' },
  aiStatusOffHint: { en: 'set up in Settings', de: 'in den Einstellungen einrichten' },
  aiStatusUnreachable: { en: '{names} not reachable', de: '{names} nicht erreichbar' },
  aiStatusAria: {
    en: 'AI status: {label}, {status}. Opens the AI settings.',
    de: 'KI-Status: {label}, {status}. Öffnet die KI-Einstellungen.'
  },
  toastLocalOnlyOn: {
    en: 'Local only is on — AI and lookups stay on this device',
    de: '„Nur lokal“ ist an – KI und Abrufe bleiben auf diesem Gerät'
  },
  toastLocalOnlyOff: { en: 'Local only is off', de: '„Nur lokal“ ist aus' },
  onDemandHead: { en: 'On demand', de: 'Auf Anfrage' },
  onDemandNote: {
    en: 'These run by themselves in the background. With Local only they wait for your click.',
    de: 'Das läuft sonst von selbst im Hintergrund. Mit „Nur lokal“ wartet es auf deinen Klick.'
  },
  onDemandNoteLocal: {
    en: 'Local only is on — nothing below runs by itself. Use the buttons when you want it.',
    de: '„Nur lokal“ ist an – nichts davon läuft von selbst. Nutze die Schaltflächen, wenn du es brauchst.'
  },
  updatesHead: { en: 'Updates', de: 'Updates' },
  updateUpToDate: { en: 'You are up to date.', de: 'Du bist auf dem neuesten Stand.' },
  updateDownloading: { en: 'Downloading version {v}…', de: 'Version {v} wird geladen …' },
  updateReady: {
    en: 'Version {v} is ready and installs when you quit.',
    de: 'Version {v} ist bereit und wird beim Beenden installiert.'
  },
  updateRestart: { en: 'Restart to update', de: 'Neu starten und aktualisieren' },
  embedHead: { en: 'Search model', de: 'Suchmodell' },
  embedReady: {
    en: 'ready — semantic search on ({n}/{total} emails indexed)',
    de: 'bereit – semantische Suche aktiv ({n}/{total} E-Mails indexiert)'
  },
  embedMissing: {
    en: 'not downloaded yet — it loads by itself, or start it now',
    de: 'noch nicht geladen – wird automatisch geladen, oder starte es jetzt'
  },
  embedMissingLocal: {
    en: 'not downloaded — search uses full text only',
    de: 'nicht geladen – die Suche nutzt nur Volltext'
  },
  embedDownload: { en: 'Download search model (~120 MB)', de: 'Suchmodell laden (~120 MB)' },
  embedDownloading: { en: 'Downloading…', de: 'Lädt…' },
  toastEmbedReady: {
    en: '✓ Search model ready — indexing starts',
    de: '✓ Suchmodell bereit – Indexierung startet'
  },

  // ── Rules (Design 3c — Letterpress) ──
  rulesHead: { en: 'Rules', de: 'Regeln' },
  rulesPlaceholder: {
    en: 'e.g. “always archive Hetzner invoices and make a task”',
    de: 'z. B. „Hetzner-Rechnungen immer archivieren und als Aufgabe anlegen“'
  },
  rulesDraftBtn: { en: 'Draft — ↵', de: 'Vorschlag – ↵' },
  rulesDrafting: { en: 'Thinking…', de: 'Denkt nach…' },
  rulesShowJson: { en: 'Show rule JSON ▸', de: 'Regel-JSON anzeigen ▸' },
  rulesHideJson: { en: 'Hide rule JSON ▾', de: 'Regel-JSON ausblenden ▾' },
  rulesActivate: { en: 'Activate rule', de: 'Regel aktivieren' },
  rulesDiscard: { en: 'Discard', de: 'Verwerfen' },
  rulesActive: { en: 'Active', de: 'Aktiv' },
  rulesInactive: { en: 'Inactive', de: 'Inaktiv' },
  rulesHits: { en: '{n} hits so far', de: 'bisher {n} Treffer' },
  rulesDelete: { en: 'Delete rule', de: 'Regel löschen' },
  rulesEmpty: {
    en: 'No rules yet. Describe one above — the owl builds it.',
    de: 'Noch keine Regeln. Beschreibe oben eine – die Eule baut daraus eine feste Regel.'
  },
  syncRangeLabel: { en: 'Sync range', de: 'Sync-Zeitraum' },
  syncRangeStd: {
    en: 'Default — 90 days (search: 6 months)',
    de: 'Standard – 90 Tage (Suche: 6 Monate)'
  },
  syncRange30: { en: 'Last 30 days', de: 'Letzte 30 Tage' },
  syncRange90: { en: 'Last 90 days', de: 'Letzte 90 Tage' },
  syncRange365: { en: 'Last year', de: 'Letztes Jahr' },
  syncRangeAll: { en: 'Everything', de: 'Alles' },
  syncRangeDays: { en: '{n} days', de: '{n} Tage' },
  toastSyncRange: {
    en: 'Sync range saved — adjusting in the background',
    de: 'Zeitraum gespeichert – wird im Hintergrund angepasst'
  },
  notSpamBtn: { en: 'Not spam → inbox', de: 'Kein Spam → Posteingang' },
  cmdFolderInbox: { en: 'Folder: Inbox', de: 'Ordner: Posteingang' },
  cmdFolderSent: { en: 'Folder: Sent', de: 'Ordner: Gesendet' },
  cmdSig: { en: 'Edit signature', de: 'Signatur bearbeiten' },
  cmdSigNote: { en: 'builder \u00b7 image', de: 'Baukasten \u00b7 Bild' },
  sigBlocks: { en: 'Blocks', de: 'Bausteine' },
  sigBlocksHint: { en: 'click to add or remove', de: 'zum Hinzufügen oder Entfernen anklicken' },
  sigShape: { en: 'Shape', de: 'Form' },
  sigShapeCircle: { en: 'Circle', de: 'Kreis' },
  sigShapeRounded: { en: 'Rounded', de: 'Abgerundet' },
  sigShapeRect: { en: 'Square', de: 'Eckig' },
  sigPosLeft: { en: 'Left', de: 'Links' },
  sigPosTop: { en: 'On top', de: 'Oben' },
  sigPosBottom: { en: 'Below', de: 'Unten' },
  sigOrder: { en: 'Arrangement', de: 'Anordnung' },
  sigOrderHint: {
    en: 'edit text inline \u00b7 reorder with arrows',
    de: 'Text direkt bearbeiten \u00b7 mit Pfeilen sortieren'
  },
  sigPreview: { en: 'Preview', de: 'Vorschau' },
  sigPreviewSub: {
    en: 'as recipients of {addr} will see it',
    de: 'so sehen es die Empfänger von {addr}'
  },
  sigPreviewBody: {
    en: '… I will get back to you on Thursday with the details.',
    de: '… ich melde mich am Donnerstag mit den Details.'
  },
  sigImgHint: { en: 'click or drop an image', de: 'Bild anklicken oder hineinziehen' },
  sigImgBorder: { en: 'Border', de: 'Rahmen' },
  sigImgPadding: { en: 'Padding', de: 'Abstand' },
  sigImgPaddingLess: { en: 'Less padding', de: 'Weniger Abstand' },
  sigImgPaddingMore: { en: 'More padding', de: 'Mehr Abstand' },
  sigMoveUp: { en: 'Move {block} up', de: '{block} nach oben' },
  sigMoveDown: { en: 'Move {block} down', de: '{block} nach unten' },
  sigRemoveBlock: { en: 'Remove {block}', de: '{block} entfernen' },
  sigImgBackground: { en: 'Background', de: 'Hintergrund' },
  sigImgBackgroundTransparent: { en: 'Transparent', de: 'Transparent' },
  // Curated swatches instead of the OS color picker (Design 3f)
  sigSwatchPaper: { en: 'Paper', de: 'Papier' },
  sigSwatchPastel: { en: 'Pastel {hex}', de: 'Pastell {hex}' },
  sigSwatchInk: { en: 'Ink', de: 'Tinte' },
  sigSwatchCustom: { en: 'Saved color {hex}', de: 'Gespeicherte Farbe {hex}' },
  sigImgFootnote: {
    en: 'With an image the email is sent as HTML · Without one, as plain text',
    de: 'Mit Bild wird die E-Mail als HTML gesendet · Ohne Bild als reiner Text'
  },
  sigGreetingFootnote: {
    en: 'The closing line comes from your learned style, not from the signature.',
    de: 'Die Grußformel stammt aus deinem gelernten Stil, nicht aus der Signatur.'
  },
  sigBlock_name: { en: 'Name', de: 'Name' },
  sigBlock_title: { en: 'Title', de: 'Position' },
  sigBlock_studio: { en: 'Company', de: 'Firma' },
  sigBlock_phone: { en: 'Phone', de: 'Telefon' },
  sigBlock_website: { en: 'Website', de: 'Webseite' },
  sigBlock_address: { en: 'Address', de: 'Anschrift' },
  sigBlock_claim: { en: 'Tagline', de: 'Slogan' },
  sigBlock_rule: { en: 'Divider', de: 'Trennlinie' },
  sigBlock_img: { en: 'Image', de: 'Bild' },
  cmdFolderSpam: { en: 'Folder: Spam', de: 'Ordner: Spam' },
  cmdFolderSpamNote: { en: 'the owl pre-sorts', de: 'die Eule sortiert vor' },
  toName: { en: 'To: {name}', de: 'An: {name}' },
  quoteShow: { en: 'show earlier messages', de: 'frühere Nachrichten anzeigen' },
  quoteHide: { en: 'hide earlier messages', de: 'frühere Nachrichten ausblenden' },
  mailAttachmentOne: { en: '1 attachment', de: '1 Anhang' },
  mailAttachmentMany: { en: '{count} attachments', de: '{count} Anhänge' },
  mailAttachmentsLoading: { en: 'Loading attachments', de: 'Anhänge werden geladen' },
  mailAttachmentsTotal: { en: 'Total {size}', de: 'Gesamt {size}' },
  mailAttachmentUnknown: { en: 'Unnamed attachment', de: 'Unbenannter Anhang' },
  mailAttachmentSave: { en: 'Save', de: 'Speichern' },
  mailAttachmentSaving: { en: 'Saving', de: 'Wird gespeichert' },
  mailAttachmentSaved: { en: 'Saved', de: 'Gespeichert' },
  mailAttachmentRetry: { en: 'Try again', de: 'Nochmal' },
  mailAttachmentSaveAria: { en: 'Save attachment {filename}', de: 'Anhang {filename} speichern' },
  mailAttachmentSavedToast: { en: 'Saved: {filename}', de: 'Gespeichert: {filename}' },
  mailAttachmentSaveFailed: {
    en: 'Could not save {filename}',
    de: '{filename} konnte nicht gespeichert werden'
  },
  mailAttachmentTypePdf: { en: 'PDF document', de: 'PDF-Dokument' },
  mailAttachmentTypeImage: { en: 'Image', de: 'Bild' },
  mailAttachmentTypeDocument: { en: 'Document', de: 'Dokument' },
  mailAttachmentTypeSpreadsheet: { en: 'Spreadsheet', de: 'Tabelle' },
  mailAttachmentTypePresentation: { en: 'Presentation', de: 'Präsentation' },
  mailAttachmentTypeCalendar: { en: 'Calendar', de: 'Kalender' },
  mailAttachmentTypeArchive: { en: 'Archive', de: 'Archiv' },
  mailAttachmentTypeAudio: { en: 'Audio', de: 'Audio' },
  mailAttachmentTypeVideo: { en: 'Video', de: 'Video' },
  mailAttachmentTypeText: { en: 'Text file', de: 'Textdatei' },
  mailAttachmentTypeFile: { en: 'File', de: 'Datei' },
  composeHead: { en: 'New email', de: 'Neue E-Mail' },
  composeSub: {
    en: 'The owl writes in this address’s voice',
    de: 'Die Eule schreibt im Stil dieser Adresse'
  },
  composeToPh: { en: 'name or address…', de: 'Name oder Adresse…' },
  composeSubjectPh: { en: 'what is it about?', de: 'worum geht’s?' },
  composeFormatting: { en: 'formatting', de: 'Formatierung' },
  composeHideFormatting: { en: 'Hide formatting', de: 'Formatierung ausblenden' },
  composeBold: { en: 'Bold', de: 'Fett' },
  composeItalic: { en: 'Italic', de: 'Kursiv' },
  composeUnderline: { en: 'Underline', de: 'Unterstrichen' },
  composeFontSize: { en: 'Font size', de: 'Schriftgröße' },
  composeSizeSmall: { en: 'Small', de: 'Klein' },
  composeSizeNormal: { en: 'Normal', de: 'Normal' },
  composeSizeLarge: { en: 'Large', de: 'Groß' },
  composeLink: { en: 'link', de: 'Link' },
  composeApply: { en: 'Apply', de: 'Übernehmen' },
  composerListening: { en: 'Recording', de: 'Aufnahme läuft' },
  composerStopRecording: { en: 'Stop recording', de: 'Aufnahme stoppen' },
  composerNewPlaceholder: { en: 'Write your email', de: 'Schreib deine E-Mail' },
  composerReplyPlaceholder: { en: 'Write your reply', de: 'Schreib deine Antwort' },
  replyScopeLabel: { en: 'Reply to', de: 'Antwort an' },
  replyAllToggle: { en: 'Reply all', de: 'Allen antworten' },
  replyAllPlus: { en: '+{N}', de: '+{N}' },
  replyExtraAria: {
    en: 'Add recipients (to/CC/BCC)',
    de: 'Weitere Empfänger hinzufügen (An/CC/BCC)'
  },
  replyExtraTo: { en: '+To', de: '+An' },
  replyDropRecipient: {
    en: 'Do not reply to {addr}',
    de: 'Nicht an {addr} antworten'
  },
  replyRestoreRecipients: {
    en: 'Restore the removed recipients',
    de: 'Entfernte Empfänger wiederherstellen'
  },
  replyNoRecipient: {
    en: 'nobody — add a recipient with +',
    de: 'niemand – füge über + einen Empfänger hinzu'
  },
  replyAllToggleAria: {
    en: 'reply to all — {n} more recipients',
    de: 'allen antworten – {n} weitere Empfänger'
  },
  sendToN: { en: 'Send to {n}', de: 'An {n} senden' },
  toastReplyAllAlone: {
    en: 'No other recipients — the reply goes to the sender.',
    de: 'Keine weiteren Empfänger – die Antwort geht an den Absender.'
  },
  composerTranscribing: { en: 'Processing dictation', de: 'Diktat wird verarbeitet' },
  composerKeepsText: { en: 'Your text stays in place', de: 'Dein Text bleibt erhalten' },
  composerGenerating: { en: 'The owl is writing', de: 'Die Eule formuliert' },
  composerThinking: { en: 'The owl is thinking', de: 'Die Eule denkt nach' },
  composerThinkingNote: {
    en: 'A local thinking model — this can take a minute. Your text stays in place.',
    de: 'Ein lokales Modell denkt nach – das kann eine Minute dauern. Dein Text bleibt erhalten.'
  },
  composerNoRecording: {
    en: 'No usable recording was found. You can keep typing.',
    de: 'Es wurde keine brauchbare Aufnahme erkannt. Du kannst einfach weiterschreiben.'
  },
  composerGenerationError: {
    en: 'The owl did not return a draft. Your original text is still here.',
    de: 'Die Eule hat keinen Entwurf geliefert. Dein ursprünglicher Text ist noch da.'
  },
  composerDictationInserted: { en: '✓ Dictation inserted', de: '✓ Diktat eingefügt' },
  composerRetry: { en: 'Try again', de: 'Erneut versuchen' },
  composerDismiss: { en: 'Dismiss', de: 'Schließen' },
  composerRestoreOriginal: { en: 'Restore original', de: 'Original wiederherstellen' },
  composerSendReply: { en: 'Send reply', de: 'Antwort senden' },
  composerSendMessage: { en: 'Send email', de: 'E-Mail senden' },
  composerSending: { en: 'Sending…', de: 'Wird gesendet…' },
  composerDictate: { en: 'Dictate', de: 'Diktieren' },
  composerFormat: { en: 'Format', de: 'Format' },
  composerDiscard: { en: 'Discard draft', de: 'Entwurf verwerfen' },
  composerClose: { en: 'Close', de: 'Schließen' },
  composerToolbarAria: { en: 'Send and writing tools', de: 'Senden und Schreibwerkzeuge' },
  replyThreadBelow: { en: 'Conversation', de: 'Verlauf' },
  railCollapse: { en: 'Hide the owl', de: 'Eule ausblenden' },
  toastInvalidLink: {
    en: 'Please enter a valid web or email address',
    de: 'Bitte gib eine gültige Web- oder E-Mail-Adresse ein'
  },
  toastNoRecipient: { en: 'Add at least one recipient', de: 'Gib mindestens einen Empfänger an' },
  toastNoIdea: {
    en: 'Tell the owl what to write, or write some text first.',
    de: 'Sag der Eule, was sie schreiben soll, oder schreib zuerst etwas Text.'
  },
  loading: { en: 'loading…', de: 'lädt…' },

  // ── Spell checking ──
  followupDays: { en: '{n} days silent', de: '{n} Tage ohne Antwort' },
  spellIgnore: { en: 'Ignore', de: 'Ignorieren' },
  spellNoSuggestions: { en: 'no suggestions', de: 'keine Vorschläge' },

  // Rules with AI condition
  ruleAiCondition: { en: 'AI condition', de: 'KI-Bedingung' },
  ruleAiNeedsModel: {
    en: 'Needs a decision model (Settings → Owl) — skipped until then.',
    de: 'Braucht ein Entscheidungsmodell (Einstellungen → Eule) – wird bis dahin übersprungen.'
  }
} as const
