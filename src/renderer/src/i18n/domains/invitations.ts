// Invitations: organizing (event editor, send preview, prompts, settings) and
// receiving (card, Declined list). Sentence case; German nouns capitalised.
export const INVITATION_STRINGS = {
  // ── Editor: guests, message, video call ──
  ivGuests: { en: 'Guests', de: 'Gäste' },
  ivOptional: { en: 'optional', de: 'optional' },
  ivChanged: { en: 'changed', de: 'geändert' },
  ivOrganizerYou: { en: 'Organizer: {addr} (you)', de: 'Organisation: {addr} (du)' },
  ivMessage: { en: 'Message to guests', de: 'Nachricht an die Gäste' },
  ivMessageHelp: {
    en: 'Appears at the top of the invitation email. It is not saved in the event notes.',
    de: 'Steht oben in der Einladungsmail. Sie wird nicht in den Notizen des Termins gespeichert.'
  },
  ivCallAdd: { en: 'Add video call', de: 'Videoanruf hinzufügen' },
  ivCallPaste: { en: 'Paste a meeting link', de: 'Meeting-Link einfügen' },
  ivCallPasteSub: {
    en: 'Zoom, Teams, Meet, Webex or any https address',
    de: 'Zoom, Teams, Meet, Webex oder eine andere https-Adresse'
  },
  ivCallRooms: { en: 'Your personal rooms', de: 'Deine persönlichen Räume' },
  ivCallJitsi: { en: 'New Jitsi meeting', de: 'Neues Jitsi-Meeting' },
  ivCallJitsiSub: {
    en: 'on {server}, with a random room name',
    de: 'auf {server}, mit zufälligem Raumnamen'
  },
  ivCallSettings: { en: 'Video call settings', de: 'Einstellungen für Videoanrufe' },
  ivCallAddress: { en: 'Meeting address', de: 'Meeting-Adresse' },
  ivCallRecognised: { en: '{provider} meeting recognised', de: '{provider}-Meeting erkannt' },
  ivCallAddLink: { en: 'Add link', de: 'Link hinzufügen' },
  ivCallHttpsOnly: {
    en: 'Only secure https addresses can be added.',
    de: 'Nur sichere https-Adressen können hinzugefügt werden.'
  },
  ivCallNotUrl: { en: 'This is not a web address.', de: 'Das ist keine Webadresse.' },
  ivCallMeeting: { en: '{provider} meeting', de: '{provider}-Meeting' },
  ivCallGeneric: { en: 'Video call', de: 'Videoanruf' },
  ivCallCopy: { en: 'Copy link', de: 'Link kopieren' },
  ivCallCopied: { en: 'Link copied', de: 'Link kopiert' },
  ivCallChange: { en: 'Change', de: 'Ändern' },
  ivCallRemove: { en: 'Remove', de: 'Entfernen' },
  ivCallRoomFirst: {
    en: 'Guests see the room first, then the link.',
    de: 'Gäste sehen zuerst den Raum, dann den Link.'
  },

  // ── Send preview line and buttons ──
  ivGuestsN: { en: '{n} guests', de: '{n} Gäste' },
  ivAnd: { en: '{a} and {b}', de: '{a} und {b}' },
  ivPrevInvite: {
    en: 'Sends an invitation to {who} from {addr}. They are asked to answer.',
    de: 'Sendet eine Einladung an {who} von {addr}. Sie werden um eine Antwort gebeten.'
  },
  ivPrevReschedule: {
    en: 'Sends an update to {who}. The time changed, so they are asked to answer again.',
    de: 'Sendet eine Änderung an {who}. Die Zeit ist neu, deshalb werden sie erneut um eine Antwort gebeten.'
  },
  ivPrevDetails: {
    en: 'Sends an update to {who}: {fields}. Their answers stay as they are.',
    de: 'Sendet eine Änderung an {who}: {fields}. Die Antworten bleiben, wie sie sind.'
  },
  ivPrevAsk: {
    en: 'You choose on save whether to tell {who}.',
    de: 'Beim Speichern entscheidest du, ob {who} informiert werden.'
  },
  ivPrevAdded: {
    en: 'Sends an invitation to {who} (added).',
    de: 'Sendet eine Einladung an {who} (hinzugefügt).'
  },
  ivPrevRemoved: {
    en: 'Sends a cancellation to {who} (removed).',
    de: 'Sendet eine Absage an {who} (entfernt).'
  },
  ivPrevAddedRemoved: {
    en: 'Sends an invitation to {added} (added) and a cancellation to {removed} (removed).',
    de: 'Sendet eine Einladung an {added} (hinzugefügt) und eine Absage an {removed} (entfernt).'
  },
  ivPrevOthers: {
    en: 'The other {n} guests are not notified.',
    de: 'Die anderen {n} Gäste werden nicht benachrichtigt.'
  },
  ivPrevOther1: {
    en: 'The other guest is not notified.',
    de: 'Der andere Gast wird nicht benachrichtigt.'
  },
  ivPrevServer: {
    en: 'Your calendar server {host} sends the invitation to {who}.',
    de: 'Dein Kalenderserver {host} sendet die Einladung an {who}.'
  },
  ivPrevSilent: {
    en: 'Guests are not told. Their calendars keep the old version.',
    de: 'Die Gäste erfahren nichts. In deren Kalendern bleibt die alte Version.'
  },
  ivPrevSilentNew: {
    en: 'Guests are not told. The event is only in your calendar.',
    de: 'Die Gäste erfahren nichts. Der Termin steht nur in deinem Kalender.'
  },
  ivPrevPrivate: {
    en: 'Only your own settings for this event changed. Guests are not notified.',
    de: 'Nur deine eigenen Einstellungen zum Termin sind neu. Gäste werden nicht benachrichtigt.'
  },
  ivFieldTitle: { en: 'new title', de: 'neuer Titel' },
  ivFieldNotes: { en: 'new notes', de: 'neue Notizen' },
  ivFieldPlace: { en: 'new place', de: 'neuer Ort' },
  ivFieldLink: { en: 'new video link', de: 'neuer Videolink' },
  ivFieldsMore: { en: '{list} and more', de: '{list} und mehr' },
  ivFieldTitleThe: { en: 'the title', de: 'den Titel' },
  ivFieldNotesThe: { en: 'the notes', de: 'die Notizen' },
  ivFieldPlaceThe: { en: 'the place', de: 'den Ort' },
  ivFieldLinkThe: { en: 'the video link', de: 'den Videolink' },
  ivSaveSend: { en: 'Save and send', de: 'Speichern und senden' },
  ivSaveSendUpdate: { en: 'Save and send update', de: 'Speichern und Änderung senden' },
  ivSaveSilent: { en: 'Save without notifying', de: 'Ohne Benachrichtigung speichern' },
  ivNotifyAfterAll: { en: 'Notify guests after all', de: 'Gäste doch benachrichtigen' },
  ivEncNotice: {
    en: 'Invitations are sent unencrypted. Calendar programs cannot read encrypted invitations, so the encryption rule does not apply to them.',
    de: 'Einladungen werden unverschlüsselt gesendet. Kalenderprogramme können verschlüsselte Einladungen nicht lesen, deshalb gilt die Verschlüsselungsregel für sie nicht.'
  },

  // ── "Send update?" and cancel prompts ──
  ivAskTitle: {
    en: 'Tell the guests about this change?',
    de: 'Gäste über die Änderung informieren?'
  },
  ivAskBody: {
    en: 'You changed {fields}. {who} have this event in their calendar. Their answers stay as they are.',
    de: 'Du hast {fields} geändert. {who} haben diesen Termin im Kalender. Die Antworten bleiben, wie sie sind.'
  },
  ivAskBody1: {
    en: 'You changed {fields}. {who} has this event in their calendar. Their answer stays as it is.',
    de: 'Du hast {fields} geändert. {who} hat diesen Termin im Kalender. Die Antwort bleibt, wie sie ist.'
  },
  ivAskSend: { en: 'Send update', de: 'Änderung senden' },
  ivAskFoot: { en: 'You are asked every time.', de: 'Du wirst jedes Mal gefragt.' },
  ivAskSettings: { en: 'Change in settings', de: 'In den Einstellungen ändern' },
  ivCancelTitle: { en: 'Delete and cancel for {who}?', de: 'Löschen und für {who} absagen?' },
  ivCancelTitleThis: {
    en: 'Cancel this occurrence for {who}?',
    de: 'Diesen Termin der Serie für {who} absagen?'
  },
  ivCancelTitleFollowing: {
    en: 'Cancel this and all following for {who}?',
    de: 'Diesen und alle folgenden für {who} absagen?'
  },
  ivCancelBody: {
    en: '{who} get a cancellation and the event leaves their calendars.',
    de: '{who} bekommen eine Absage, und der Termin verschwindet aus ihren Kalendern.'
  },
  ivCancelBody1: {
    en: '{who} gets a cancellation and the event leaves their calendar.',
    de: '{who} bekommt eine Absage, und der Termin verschwindet aus dem Kalender.'
  },
  ivCancelServer: {
    en: 'Your calendar server sends the cancellation.',
    de: 'Dein Kalenderserver sendet die Absage.'
  },
  ivCancelNotify: { en: 'Delete and notify', de: 'Löschen und benachrichtigen' },
  ivCancelSilent: { en: 'Delete without notifying', de: 'Ohne Benachrichtigung löschen' },
  ivCancelDelete: { en: 'Delete event', de: 'Termin löschen' },
  ivCancelKeep: { en: 'Keep event', de: 'Termin behalten' },

  // ── Guest delivery ──
  ivDelSent: { en: 'Invitation sent {when}', de: 'Einladung gesendet {when}' },
  ivDelSentTip: {
    en: 'Sent means the mail server accepted it, not that the guest has read it.',
    de: 'Gesendet heißt: Der Mailserver hat sie angenommen, nicht dass der Gast sie gelesen hat.'
  },
  ivDelWaiting: {
    en: 'Waiting for the calendar to sync, then the invitation goes out.',
    de: 'Wartet auf den Kalenderabgleich, dann geht die Einladung raus.'
  },
  ivDelRejected: {
    en: 'The mail server refused this address ({detail}).',
    de: 'Der Mailserver hat diese Adresse abgelehnt ({detail}).'
  },
  ivDelFailed: {
    en: 'The invitation could not be sent ({detail}).',
    de: 'Die Einladung konnte nicht gesendet werden ({detail}).'
  },
  ivDelServer: {
    en: 'Delivered by your calendar server',
    de: 'Von deinem Kalenderserver zugestellt'
  },
  ivDelServerFailed: {
    en: 'Your calendar server could not deliver it ({detail}).',
    de: 'Dein Kalenderserver konnte sie nicht zustellen ({detail}).'
  },
  ivDelNotDelivered: { en: 'not delivered', de: 'nicht zugestellt' },
  ivDelSummary: { en: '{n} not delivered', de: '{n} nicht zugestellt' },
  ivAcceptedN: { en: '{n} accepted', de: '{n} zugesagt' },

  // ── Settings › Calendars & contacts › Invitations ──
  ivSetHead: { en: 'Invitations', de: 'Einladungen' },
  ivSetSub: {
    en: 'Who sends them, what guests hear about changes, and video calls.',
    de: 'Wer sie verschickt, was Gäste von Änderungen erfahren, und Videoanrufe.'
  },
  ivSetSender: { en: 'Who sends invitations', de: 'Wer Einladungen verschickt' },
  ivSetSenderServer: { en: 'Your calendar server', de: 'Dein Kalenderserver' },
  ivSetSenderServerSub: {
    en: 'Recommended. This server sends invitations and updates to guests itself.',
    de: 'Empfohlen. Dieser Server verschickt Einladungen und Änderungen selbst an die Gäste.'
  },
  ivSetSenderServerOff: {
    en: 'Not available: this server does not send invitations itself.',
    de: 'Nicht verfügbar: Dieser Server verschickt Einladungen nicht selbst.'
  },
  ivSetSenderNoctua: { en: 'Noctua, by email', de: 'Noctua, per E-Mail' },
  ivSetSenderNoctuaSub: {
    en: 'Invitations go out through your email account.',
    de: 'Einladungen gehen über dein E-Mail-Konto raus.'
  },
  ivSetNoAccounts: {
    en: 'Connect a calendar first.',
    de: 'Verbinde zuerst einen Kalender.'
  },
  ivSetChanges: { en: 'Changes to events with guests', de: 'Änderungen an Terminen mit Gästen' },
  ivSetAsk: { en: 'Ask every time', de: 'Jedes Mal fragen' },
  ivSetAskSub: {
    en: 'On save, Noctua asks whether to send the update or save without notifying.',
    de: 'Beim Speichern fragt Noctua, ob die Änderung gesendet oder ohne Benachrichtigung gespeichert wird.'
  },
  ivSetAuto: { en: 'Send automatically', de: 'Automatisch senden' },
  ivSetAutoSub: {
    en: 'The update goes out when you save. The editor shows it above Save, with “Save without notifying” one click away.',
    de: 'Die Änderung geht beim Speichern raus. Der Editor zeigt das über „Speichern“ an; „Ohne Benachrichtigung speichern“ ist einen Klick entfernt.'
  },
  ivSetChangesNote: {
    en: 'A new date or time always goes to guests and asks them to answer again, unless you choose “Save without notifying”.',
    de: 'Ein neues Datum oder eine neue Zeit geht immer an die Gäste und bittet sie erneut um eine Antwort, außer du wählst „Ohne Benachrichtigung speichern“.'
  },
  ivSetJitsi: { en: 'Jitsi server', de: 'Jitsi-Server' },
  ivSetJitsiPh: { en: 'https://meet.example.org', de: 'https://meet.example.org' },
  ivSetJitsiSub: {
    en: '“New Jitsi meeting” appears in “Add video call” once a server is set. Noctua makes up a random room name on your computer.',
    de: '„Neues Jitsi-Meeting“ erscheint unter „Videoanruf hinzufügen“, sobald ein Server eingetragen ist. Noctua denkt sich den zufälligen Raumnamen auf deinem Computer aus.'
  },
  ivSetRooms: { en: 'Personal rooms', de: 'Persönliche Räume' },
  ivSetRoomsSub: {
    en: 'Meeting rooms with a fixed address, such as your Zoom or Teams room. Up to {n}.',
    de: 'Meeting-Räume mit fester Adresse, zum Beispiel dein Zoom- oder Teams-Raum. Bis zu {n}.'
  },
  ivSetRoomAdd: { en: 'Add a room', de: 'Raum hinzufügen' },
  ivSetRoomName: { en: 'Name', de: 'Name' },
  ivSetRoomUrl: { en: 'Address', de: 'Adresse' },
  ivSetRoomRemove: { en: 'Remove {name}', de: '{name} entfernen' },
  ivSetSaved: { en: 'Saved', de: 'Gespeichert' }
} as const
