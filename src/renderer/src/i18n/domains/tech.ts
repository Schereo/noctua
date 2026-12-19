export const TECH_STRINGS = {
  // ── Error boundary: a part of the window stopped rendering ──
  errPanelHead: { en: 'Something went wrong here', de: 'Hier ist etwas schiefgegangen' },
  errPanelText: {
    en: 'Noctua stopped this part of the window. What was already saved is safe, and the rest of the app still works.',
    de: 'Noctua hat diesen Teil des Fensters angehalten. Bereits Gespeichertes ist sicher, der Rest der App läuft weiter.'
  },
  errPanelTextWhole: {
    en: 'Noctua stopped the window. What was already saved is safe. Try again, or reload the window.',
    de: 'Noctua hat das Fenster angehalten. Bereits Gespeichertes ist sicher. Versuch es noch einmal oder lade das Fenster neu.'
  },
  errPanelRetry: { en: 'Try again', de: 'Noch einmal versuchen' },
  errPanelReload: { en: 'Reload window', de: 'Fenster neu laden' },
  errPanelCloseEditor: { en: 'Close the editor', de: 'Editor schließen' },
  // ── Report a problem: local error log, reviewed before sharing ──
  reportTitle: { en: 'Report a problem', de: 'Problem melden' },
  reportIntro: {
    en: 'Nothing is sent automatically. Below is what Noctua recorded on this device, with addresses, file paths and server names removed. Read it, then copy it or open the report form.',
    de: 'Nichts wird automatisch gesendet. Unten steht, was Noctua auf diesem Gerät festgehalten hat, ohne Adressen, Dateipfade und Servernamen. Lies es durch, dann kopiere es oder öffne das Meldeformular.'
  },
  reportDescribe: { en: 'What were you doing?', de: 'Was hast du gerade gemacht?' },
  reportDescribePlaceholder: {
    en: 'e.g. I changed the date of a meeting to make it a series',
    de: 'z. B. Ich habe das Datum eines Termins geändert, um eine Serie daraus zu machen'
  },
  reportPreview: { en: 'Report · {n} recorded errors', de: 'Bericht · {n} erfasste Fehler' },
  reportLoading: { en: 'Loading the error log…', de: 'Fehlerprotokoll wird geladen …' },
  reportLoadFailed: {
    en: 'The error log could not be read.',
    de: 'Das Fehlerprotokoll konnte nicht gelesen werden.'
  },
  reportOpenGithub: { en: 'Copy and open GitHub issue', de: 'Kopieren und GitHub-Issue öffnen' },
  reportOpenSupport: { en: 'Copy and contact support', de: 'Kopieren und Support kontaktieren' },
  reportCopy: { en: 'Copy report', de: 'Bericht kopieren' },
  reportClear: { en: 'Delete error log', de: 'Fehlerprotokoll löschen' },
  reportClose: { en: 'Close', de: 'Schließen' },
  reportCopied: { en: 'Report copied.', de: 'Bericht kopiert.' },
  reportCopyFailed: { en: 'Copying failed.', de: 'Kopieren fehlgeschlagen.' },
  reportOpened: {
    en: 'Opened in your browser. The full report is on the clipboard.',
    de: 'Im Browser geöffnet. Der vollständige Bericht liegt in der Zwischenablage.'
  },
  reportOpenFailed: {
    en: 'Could not open the browser. The report is on the clipboard.',
    de: 'Browser konnte nicht geöffnet werden. Der Bericht liegt in der Zwischenablage.'
  },
  reportCleared: { en: 'Error log deleted.', de: 'Fehlerprotokoll gelöscht.' },
  reportSettingsText: {
    en: 'Crashes and unexpected errors, kept on this device only (at most 200, scrubbed). Nothing is sent unless you report it.',
    de: 'Abstürze und unerwartete Fehler, nur auf diesem Gerät gespeichert (höchstens 200, bereinigt). Gesendet wird nur, was du selbst meldest.'
  },
  reportSettingsCount: { en: '{n} recorded', de: '{n} erfasst' },
  // ── Command palette: Settings › Help ──
  cmdTech: { en: 'Help', de: 'Hilfe' },
  cmdTechNote: {
    en: 'shortcuts, report a problem, diagnostics',
    de: 'Kurzbefehle, Problem melden, Diagnose'
  },

  techNetTitle: { en: 'Network connections', de: 'Netzwerkverbindungen' },
  techNetCap: {
    en: 'Computed from your accounts, AI profiles, update source and the Local only switch. Tracking pixels and remote images stay blocked unless you allow them.',
    de: 'Berechnet aus deinen Konten, KI-Profilen, der Update-Quelle und dem Schalter „Nur lokal“. Tracking-Pixel und externe Bilder bleiben blockiert, solange du sie nicht erlaubst.'
  },
  techNetLocalOnlyOn: { en: 'Local only: on', de: 'Nur lokal: an' },
  techNetLocalOnlyOff: { en: 'Local only: off', de: 'Nur lokal: aus' },
  techNetKindMail: { en: 'Email server', de: 'E-Mail-Server' },
  techNetKindCalendar: { en: 'Calendar server', de: 'Kalenderserver' },
  techNetKindKeys: { en: 'Key lookup', de: 'Schlüsselsuche' },
  techNetKindOauth: { en: 'Sign-in (OAuth)', de: 'Anmeldung (OAuth)' },
  techNetKindAi: { en: 'AI profile', de: 'KI-Profil' },
  techNetKindUpdates: { en: 'Update check', de: 'Update-Prüfung' },
  techNetKindEmbeddings: { en: 'Search model', de: 'Suchmodell' },
  techNetActive: { en: 'Active', de: 'Aktiv' },
  techNetBlocked: { en: 'Blocked (local only)', de: 'Gesperrt (nur lokal)' },
  techNetManual: { en: 'Only on request', de: 'Nur auf Anfrage' },
  techNetOnDemand: { en: 'Download on demand', de: 'Download bei Bedarf' },
  techNetCached: { en: 'Cached · No network', de: 'Im Cache · Kein Netz' },
  techNetOff: { en: 'Off', de: 'Aus' },
  techNetLocal: { en: 'Local', de: 'Lokal' },
  techNetExternal: { en: 'External', de: 'Extern' },
  techNetTaskTriage: { en: 'triage', de: 'Vorsortierung' },
  techNetTaskDraft: { en: 'drafts', de: 'Entwürfe' },
  techNetTaskStt: { en: 'dictation', de: 'Diktat' },
  techNetTaskDecision: { en: 'decisions', de: 'Entscheidungen' },

  // Decision models (Ollama System One: clef-flash, nimble, …)
  modelDecision: { en: 'Decisions', de: 'Entscheidungen' },
  modelDecisionSub: {
    en: 'optional · decision model on your own Ollama server',
    de: 'optional · Entscheidungsmodell auf deinem eigenen Ollama-Server'
  },
  decisionExplain: {
    en: 'Sorts, prioritizes, and checks emails without generating text — faster and cheaper.',
    de: 'Sortiert, priorisiert und prüft E-Mails ohne Text zu erzeugen – schneller und sparsamer.'
  },
  decisionUses: {
    en: 'Used for sorting, priority, reply tracking, event hints, the phishing warning, and rules with an AI condition. Your writing model only steps in where text is needed.',
    de: 'Genutzt für Sortierung, Priorität, Nachverfolgung, Terminhinweise, die Phishing-Warnung und Regeln mit KI-Bedingung. Dein Schreibmodell springt nur ein, wo Text gebraucht wird.'
  },
  decisionOff: { en: 'Off', de: 'Aus' },
  decisionModelHint: {
    en: 'e.g. ollama pull clef-flash (Ollama 0.35.1 or newer)',
    de: 'z. B. „ollama pull clef-flash“ (Ollama ab 0.35.1)'
  },
  decisionNoModels: {
    en: 'No decision model found on this server.',
    de: 'Auf diesem Server wurde kein Entscheidungsmodell gefunden.'
  },
  decisionLocalNote: {
    en: 'Runs only on your own server — nothing leaves your device.',
    de: 'Läuft nur auf deinem eigenen Server – nichts verlässt dein Gerät.'
  },
  decisionTest: { en: 'Test', de: 'Testen' },
  decisionTestOk: {
    en: '✓ Works · {ms} ms · invoice {invoice} · urgency {urgency}',
    de: '✓ Funktioniert · {ms} ms · Rechnung {invoice} · Dringlichkeit {urgency}'
  },
  toastDecisionModel: {
    en: 'Decisions now by {model}',
    de: 'Entscheidungen trifft jetzt {model}'
  },
  toastDecisionOff: {
    en: 'Decision model switched off',
    de: 'Entscheidungsmodell ausgeschaltet'
  },
  obAiDecisionLabel: { en: 'Decisions', de: 'Entscheidungen' },
  obAiDecisionFound: {
    en: 'Decision model found — it sorts your email faster, without generating text.',
    de: 'Entscheidungsmodell gefunden – es sortiert deine E-Mails schneller, ohne Text zu erzeugen.'
  },
  obAiDecisionTip: {
    en: 'Tip: ollama pull clef-flash for faster sorting',
    de: 'Tipp: „ollama pull clef-flash“ für schnellere Sortierung'
  },

  // Performance diagnostics (technology page)
  diagTitle: { en: 'Performance diagnostics', de: 'Leistungsdiagnose' },
  diagToggle: { en: 'Measure', de: 'Messen' },
  diagCap: {
    en: 'Measures on this Mac where time and CPU go: operations, database queries, sync, AI queue and the UI. Only names of operations and numbers are recorded, never email content. Nothing is sent: export a ZIP when you want to share it.',
    de: 'Misst auf diesem Mac, wohin Zeit und CPU gehen: Operationen, Datenbankabfragen, Sync, KI-Warteschlange und Oberfläche. Erfasst werden nur Namen von Operationen und Zahlen, nie Inhalte von E-Mails. Nichts wird gesendet: Exportiere ein ZIP, wenn du es teilen möchtest.'
  },
  diagCpu: { en: 'CPU main · all', de: 'CPU Haupt · alle' },
  diagMemory: { en: 'Memory main · all', de: 'Speicher Haupt · alle' },
  diagLoop: { en: 'Event loop p99 / max', de: 'Event-Loop p99 / max' },
  diagSql: { en: 'SQL last 5 s', de: 'SQL letzte 5 s' },
  diagOperation: { en: 'Operation', de: 'Operation' },
  diagCalls: { en: 'Calls', de: 'Aufrufe' },
  diagMax: { en: 'Max', de: 'Max' },
  diagTotal: { en: 'Total', de: 'Summe' },
  diagMedian: { en: 'Median', de: 'Median' },
  diagDuration: { en: 'Duration', de: 'Dauer' },
  diagStatements: { en: 'Queries', de: 'Abfragen' },
  diagSlowest: { en: 'Slowest events', de: 'Langsamste Ereignisse' },
  diagBenchCase: { en: 'Benchmark', de: 'Benchmark' },
  diagBenchRun: { en: 'Run benchmark', de: 'Benchmark starten' },
  diagBenchRunning: { en: 'Measuring …', de: 'Misst …' },
  diagFullScans: {
    en: '{n} of {total} queries read a whole table without an index',
    de: '{n} von {total} Abfragen lesen eine ganze Tabelle ohne Index'
  },
  diagExport: { en: 'Export diagnostics (.zip)', de: 'Diagnose exportieren (.zip)' },
  diagExporting: { en: 'Exporting …', de: 'Exportiert …' },
  diagWithBenchmark: { en: 'with benchmark', de: 'mit Benchmark' },
  diagExported: { en: 'Saved {file}.', de: '{file} gespeichert.' },
  diagExportFailed: { en: 'Export failed.', de: 'Export fehlgeschlagen.' },
  diagClear: { en: 'Delete measurements', de: 'Messwerte löschen' },
  diagCleared: { en: 'Measurements deleted.', de: 'Messwerte gelöscht.' },
  diagStored: {
    en: '{samples} samples · {n} earlier sessions on this Mac',
    de: '{samples} Messpunkte · {n} frühere Sitzungen auf diesem Mac'
  },

  // Performance budgets (same section, always on)
  diagBudgetTitle: { en: 'Performance budgets', de: 'Leistungsbudgets' },
  diagBudgetCap: {
    en: 'Always measured, without the switch above — local only, nothing is sent. Cold = app process start, warm = new window while the app keeps running. p95 means: 95 of 100 cases were at least this fast.',
    de: 'Immer gemessen, ohne den Schalter oben – nur lokal, nichts wird gesendet. Kalt = Start des Programms, warm = neues Fenster im laufenden Programm. p95 heißt: 95 von 100 Fällen waren mindestens so schnell.'
  },
  diagBudgetCold: {
    en: 'Cold start to a usable inbox',
    de: 'Kaltstart bis bedienbarer Posteingang'
  },
  diagBudgetWarm: {
    en: 'Warm start to a usable inbox',
    de: 'Warmstart bis bedienbarer Posteingang'
  },
  diagBudgetCached: {
    en: 'Cached folder / cached email',
    de: 'Ordner aus dem Cache / E-Mail aus dem Cache'
  },
  diagBudgetDelta: {
    en: 'Extra time with AI and sync running',
    de: 'Mehrzeit bei laufender KI und laufendem Sync'
  },
  diagBudgetLoop: {
    en: 'Main event loop under background load',
    de: 'Main-Event-Loop unter Hintergrundlast'
  },
  diagBudgetPass: { en: 'within budget', de: 'erfüllt' },
  diagBudgetFail: { en: 'over budget', de: 'über Budget' },
  diagBudgetInsufficient: { en: 'too few samples', de: 'zu wenig Messwerte' },
  diagBudgetThreshold: { en: 'Budget', de: 'Budget' },
  diagBudgetMeasured: { en: 'Measured', de: 'Gemessen' },
  diagBudgetSamplesShort: { en: 'n={n}', de: 'n={n}' },
  diagBudgetBaseline: { en: 'idle {ms}', de: 'Leerlauf {ms}' },
  diagBudgetBreakdown: {
    en: 'Slowest phases and operations',
    de: 'Langsamste Phasen und Operationen'
  },
  diagBudgetBreakdownEmpty: {
    en: 'No measurements yet — the numbers appear with the next startup or the next click.',
    de: 'Noch keine Messwerte – die Zahlen erscheinen mit dem nächsten Start oder dem nächsten Klick.'
  },
  diagBudgetLaunchCold: { en: 'Cold launch', de: 'Kalter Start' },
  diagBudgetLaunchWarm: { en: 'Warm launch', de: 'Warmer Start' },
  diagBudgetCurrent: {
    en: 'This launch: {class}, {launches} launches recorded',
    de: 'Dieser Start: {class}, {launches} Starts erfasst'
  },
  diagBudgetNoLaunch: {
    en: 'No launch recorded yet.',
    de: 'Noch kein Start erfasst.'
  },
  diagBudgetActivity: {
    en: '{idle} cached clicks while idle · {active} under AI/sync load · {windows} loop windows',
    de: '{idle} Klicks im Leerlauf · {active} unter KI-/Sync-Last · {windows} Loop-Fenster'
  },
  diagPoolMainDbOpen: { en: 'Open database', de: 'Datenbank öffnen' },
  diagPoolMainDbMigrate: { en: 'Database migration', de: 'Datenbank-Migration' },
  diagPoolMainServicesInit: { en: 'Start services', de: 'Dienste starten' },
  diagPoolMainWindowCreateToReadyToShow: {
    en: 'Window until ready',
    de: 'Fenster bis bereit'
  },
  diagPoolMainDidFinishLoad: { en: 'Page loaded', de: 'Seite geladen' },
  diagPoolFolderNavCached: { en: 'Folder switch (cache)', de: 'Ordnerwechsel (Cache)' },
  diagPoolFolderNavUncached: { en: 'Folder switch (server)', de: 'Ordnerwechsel (Server)' },
  diagPoolThreadOpenCached: { en: 'Open email (cache)', de: 'E-Mail öffnen (Cache)' },
  diagPoolThreadOpenUncached: { en: 'Open email (server)', de: 'E-Mail öffnen (Server)' },
  diagPoolLoopWindowP99: {
    en: 'Event loop window (p99)',
    de: 'Event-Loop-Fenster (p99)'
  }
} as const
