// Organizer tools: who answered (event editor), remind, send again, send as
// information, and proposals for another time (cards). Sentence case; German
// nouns capitalised.
export const ORGANIZER_TOOL_STRINGS = {
  // ── Editor: who answered ──
  otTallyAccepted: { en: '{n} accepted', de: '{n} zugesagt' },
  otTallyMaybe: { en: '{n} maybe', de: '{n} vielleicht' },
  otTallyDeclined: { en: '{n} declined', de: '{n} abgesagt' },
  otTallyOpen: { en: '{n} no reply', de: '{n} offen' },
  otTallyFailed: { en: '{n} not delivered', de: '{n} nicht zugestellt' },
  otRemindN: {
    en: 'Remind {n} guests who have not answered',
    de: '{n} Gäste ohne Antwort erinnern'
  },
  otRemind1: { en: 'Remind 1 guest who has not answered', de: '1 Gast ohne Antwort erinnern' },
  otAnswered: { en: 'answered {when}', de: 'geantwortet {when}' },
  otReminded: { en: 'reminded {when}', de: 'erinnert {when}' },
  otNoAnswerDays: { en: 'no answer for {n} days', de: 'seit {n} Tagen keine Antwort' },
  otNoAnswerDay: { en: 'no answer for 1 day', de: 'seit 1 Tag keine Antwort' },
  otProposes: { en: 'proposes new time', de: 'schlägt neue Zeit vor' },
  otLookAtProposal: { en: 'Look at the proposal', de: 'Vorschlag ansehen' },
  otSendAgain: { en: 'Send invitation again', de: 'Einladung erneut senden' },
  otSendAgainShort: { en: 'Send again', de: 'Erneut senden' },
  otCopyAddress: { en: 'Copy address', de: 'Adresse kopieren' },
  otCopied: { en: 'Address copied', de: 'Adresse kopiert' },
  otActionsFor: { en: 'Actions for {name}', de: 'Aktionen für {name}' },
  otSentAgain: { en: 'Invitation sent again to {who}', de: 'Einladung erneut an {who} gesendet' },
  otSaveFirst: {
    en: 'Save your changes first to remind guests or send the invitation again.',
    de: 'Speichere zuerst deine Änderungen, um Gäste zu erinnern oder die Einladung erneut zu senden.'
  },
  otFailed: { en: 'That did not work: {reason}', de: 'Das hat nicht geklappt: {reason}' },

  // ── Editor footer: remind ──
  otRemindTitle1: { en: 'Remind {who} to answer?', de: '{who} an die Antwort erinnern?' },
  otRemindTitle: { en: 'Remind {n} guests to answer?', de: '{n} Gäste an die Antwort erinnern?' },
  otRemindBody1: {
    en: '{who} gets the invitation again, marked as a reminder. Guests who have answered get nothing, and no answer is reset.',
    de: '{who} bekommt die Einladung noch einmal, als Erinnerung gekennzeichnet. Gäste, die geantwortet haben, bekommen nichts, und keine Antwort wird zurückgesetzt.'
  },
  otRemindBody: {
    en: '{who} get the invitation again, marked as a reminder. Guests who have answered get nothing, and no answer is reset.',
    de: '{who} bekommen die Einladung noch einmal, als Erinnerung gekennzeichnet. Gäste, die geantwortet haben, bekommen nichts, und keine Antwort wird zurückgesetzt.'
  },
  otRemindSend: { en: 'Send reminder', de: 'Erinnerung senden' },
  otReminderSent: { en: 'Reminder sent to {who}', de: 'Erinnerung an {who} gesendet' },

  // ── Editor footer: send as information ──
  otInfoOpen: { en: 'Send as information…', de: 'Zur Information senden …' },
  otInfoTitle: { en: 'Send this event as information', de: 'Diesen Termin zur Information senden' },
  otInfoBody: {
    en: 'They get the event as it is now and can add it to their calendar. They are not guests: they are not asked to answer and get no updates.',
    de: 'Die Empfänger bekommen den Termin, wie er jetzt ist, und können ihn in ihren Kalender übernehmen. Gäste werden sie dadurch nicht: Niemand bittet sie um eine Antwort, und Änderungen bekommen sie nicht.'
  },
  otInfoTo: { en: 'To', de: 'An' },
  otInfoToPh: { en: 'Name or address', de: 'Name oder Adresse' },
  otInfoMessage: { en: 'Message', de: 'Nachricht' },
  otInfoSend: { en: 'Send', de: 'Senden' },
  otInfoSent: { en: 'Sent to {who} as information', de: 'Zur Information an {who} gesendet' },
  otInfoRemove: { en: 'Remove {addr}', de: '{addr} entfernen' },

  // ── Card: a guest proposes (you organize) ──
  otPropFrom: { en: '{name} proposes a new time', de: '{name} schlägt eine neue Zeit vor' },
  otPropFromPast: {
    en: '{name} proposed a new time',
    de: '{name} hat eine neue Zeit vorgeschlagen'
  },
  otPropAcceptedHead: {
    en: 'You accepted {name}’s proposal',
    de: 'Du hast den Vorschlag von {name} angenommen'
  },
  otPropKeptHead: { en: 'You kept the time', de: 'Du hast die Zeit beibehalten' },
  otPropKeepHead: { en: 'Keep the time?', de: 'Zeit beibehalten?' },
  otPropAccept: { en: 'Accept the new time', de: 'Neue Zeit annehmen' },
  otPropKeep: { en: 'Keep the time', de: 'Zeit beibehalten' },
  otPropKeepTell: {
    en: 'Keep the time and tell {name}',
    de: 'Zeit beibehalten und {name} Bescheid geben'
  },
  otPropMessageTo: { en: 'Message to {name}', de: 'Nachricht an {name}' },
  otBack: { en: 'Back', de: 'Zurück' },
  otPropYourDay: { en: 'Your {day}', de: 'Dein {day}' },
  otTimeNow: { en: 'time now', de: 'jetzige Zeit' },
  otTimeProposed: { en: 'proposed time', de: 'vorgeschlagene Zeit' },
  otPropFree: {
    en: 'You are free at the proposed time.',
    de: 'Zur vorgeschlagenen Zeit hast du Zeit.'
  },
  otPropBusy: {
    en: 'You have something else at the proposed time.',
    de: 'Zur vorgeschlagenen Zeit hast du schon etwas anderes.'
  },
  otPropDecideNote: {
    en: 'Nothing changes until you choose. Accepting moves the event and sends the update to {n} guests, who are asked to answer again. Keeping tells {name} only.',
    de: 'Bis du entscheidest, ändert sich nichts. Annehmen verschiebt den Termin und schickt die Änderung an {n} Gäste, die erneut antworten sollen. Beibehalten teilt es nur {name} mit.'
  },
  otPropHeldAccept: {
    en: 'The event moves to {time} and the update goes to {n} guests in {s} s.',
    de: 'Der Termin wird auf {time} verschoben, die Änderung geht in {s} s an {n} Gäste.'
  },
  otPropHeldKeep: {
    en: '{name} is told in {s} s that the time stays.',
    de: '{name} erfährt in {s} s, dass die Zeit bleibt.'
  },
  otPropAcceptedNote: {
    en: 'The event moved on {date}. Every guest got the update.',
    de: 'Der Termin wurde am {date} verschoben. Alle Gäste haben die Änderung bekommen.'
  },
  otPropKeptNote: {
    en: '{name} was told on {date} that the time stays.',
    de: '{name} hat am {date} erfahren, dass die Zeit bleibt.'
  },
  otPropOutdated: {
    en: 'This proposal is for an older version of the event. It is now at {time}.',
    de: 'Dieser Vorschlag gilt für eine ältere Fassung des Termins. Er ist jetzt am {time}.'
  },
  otPropSeries: {
    en: 'This proposal names no single meeting of the series, so it cannot be applied here: moving the whole series would drop its changed and canceled meetings. Answer {name} by email.',
    de: 'Dieser Vorschlag nennt keinen einzelnen Termin der Serie und lässt sich hier nicht übernehmen: Die ganze Serie zu verschieben würde ihre geänderten und abgesagten Termine verwerfen. Antworte {name} per E-Mail.'
  },
  otPropUntrusted: {
    en: 'This proposal does not come from a guest of one of your events, so it cannot be acted on.',
    de: 'Dieser Vorschlag kommt nicht von einem Gast eines deiner Termine, deshalb lässt er sich nicht übernehmen.'
  },
  otToastAccept: {
    en: '{title} moves to the new time in {s} s',
    de: '{title} wird in {s} s auf die neue Zeit verschoben'
  },
  otToastKeep: {
    en: '{name} is told in {s} s that the time stays',
    de: '{name} erfährt in {s} s, dass die Zeit bleibt'
  },

  // ── Card: propose as a guest ──
  otPropose: { en: 'Propose a new time', de: 'Neue Zeit vorschlagen' },
  otProposeTo: { en: 'Propose a new time to {name}', de: 'Neue Zeit an {name} vorschlagen' },
  otMessageTo: { en: 'Message to {name}', de: 'Nachricht an {name}' },
  otUntilDecides: {
    en: 'Until {name} decides, your answer is',
    de: 'Bis {name} entscheidet, lautet deine Antwort'
  },
  otSendProposal: { en: 'Send proposal', de: 'Vorschlag senden' },
  otProposeNote: {
    en: 'Only the organizer can move the event. The proposal goes to {name} alone, with your answer for the original time.',
    de: 'Nur die Organisation kann den Termin verschieben. Der Vorschlag geht nur an {name}, mit deiner Antwort für die ursprüngliche Zeit.'
  },
  otYouProposed: { en: 'You proposed a new time', de: 'Du hast eine neue Zeit vorgeschlagen' },
  otProposedLabel: { en: 'Proposed: {time}', de: 'Vorgeschlagen: {time}' },
  otProposalSent: {
    en: 'Sent to {name} on {date}. The event stays at its time in your calendar until {name} decides.',
    de: 'Am {date} an {name} gesendet. Der Termin bleibt bis zur Entscheidung von {name} zu seiner Zeit in deinem Kalender.'
  },
  otProposalToast: { en: 'Proposal sent to {name}', de: 'Vorschlag an {name} gesendet' },

  // ── Card: the organizer keeps the time ──
  otKeepsHead: { en: '{name} keeps the time', de: '{name} bleibt bei der Zeit' },
  otKeepsNote: {
    en: 'Answer the invitation for the time as it stands.',
    de: 'Beantworte die Einladung für die Zeit, wie sie ist.'
  },
  otKeepsUntrusted: {
    en: 'This message does not come from the organizer of the event in your calendar.',
    de: 'Diese Nachricht kommt nicht von der Organisation des Termins in deinem Kalender.'
  },
  otKeepsNoInvitation: {
    en: 'The invitation email for this event is no longer there.',
    de: 'Die Einladungs-E-Mail zu diesem Termin ist nicht mehr da.'
  },

  // ── Schedule a meeting from a mail thread ──
  otSchedule: { en: 'Schedule a meeting', de: 'Termin planen' },
  otScheduleNote: {
    en: 'opens a new event with these people',
    de: 'öffnet einen neuen Termin mit diesen Leuten'
  },
  otFromThread: { en: 'from the thread', de: 'aus der Unterhaltung' },
  otFilledIn: {
    en: 'Filled in from the thread: title and {n} people. Pick a time. Nothing is sent until you save.',
    de: 'Aus der Unterhaltung übernommen: Titel und {n} Personen. Wähl eine Zeit. Gesendet wird erst beim Speichern.'
  },
  otFilledIn1: {
    en: 'Filled in from the thread: title and one person. Pick a time. Nothing is sent until you save.',
    de: 'Aus der Unterhaltung übernommen: Titel und eine Person. Wähl eine Zeit. Gesendet wird erst beim Speichern.'
  },
  otFilledIn0: {
    en: 'Filled in from the thread: the title. Pick a time and add guests. Nothing is sent until you save.',
    de: 'Aus der Unterhaltung übernommen: der Titel. Wähl eine Zeit und füg Gäste hinzu. Gesendet wird erst beim Speichern.'
  },
  otScheduleFailed: {
    en: 'Couldn’t open the event: {err}',
    de: 'Der Termin ließ sich nicht öffnen: {err}'
  }
} as const
