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
    de: 'Beim Speichern entscheidest du, ob du {who} informierst.'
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
  ivSetSaved: { en: 'Saved', de: 'Gespeichert' },

  // ── Receiving: the invitation card ──
  icKindInvitation: { en: 'Invitation', de: 'Einladung' },
  icKindUpdate: { en: 'Update', de: 'Aktualisierung' },
  icKindSeries: { en: 'Series', de: 'Serie' },
  icKindAccepted: { en: 'Accepted', de: 'Zugesagt' },
  icKindMaybe: { en: 'Maybe', de: 'Vielleicht' },
  icKindDeclined: { en: 'Declined', de: 'Abgesagt' },
  icKindOutdated: { en: 'Out of date', de: 'Nicht mehr aktuell' },
  icKindCanceled: { en: 'Canceled', de: 'Abgesagt' },
  icKindReply: { en: 'Reply', de: 'Antwort' },
  icKindProposal: { en: 'Proposal', de: 'Gegenvorschlag' },
  icUntitled: { en: 'Untitled event', de: 'Termin ohne Titel' },
  icInvitesYou: { en: '{organizer} invites you', de: '{organizer} lädt dich ein' },
  icInvitesYouOne: {
    en: '{organizer} invites you and 1 other',
    de: '{organizer} lädt dich und 1 weitere Person ein'
  },
  icInvitesYouMany: {
    en: '{organizer} invites you and {n} others',
    de: '{organizer} lädt dich und {n} weitere ein'
  },
  icUpdatedBy: { en: '{organizer} changed {what}', de: '{organizer} hat {what} geändert' },
  icCanceledBy: {
    en: '{organizer} canceled this event',
    de: '{organizer} hat den Termin abgesagt'
  },
  icReplyFrom: { en: 'Answer from {name}', de: 'Antwort von {name}' },
  icProposalFrom: { en: '{name} proposes a new time', de: '{name} schlägt eine neue Zeit vor' },
  icSomeone: { en: 'The organizer', de: 'Die Organisation' },
  icRowWhen: { en: 'When', de: 'Wann' },
  icRowWhere: { en: 'Where', de: 'Wo' },
  icRowJoin: { en: 'Join', de: 'Teilnehmen' },
  icRowGuests: { en: 'Guests', de: 'Gäste' },
  icRowNotes: { en: 'Notes', de: 'Notizen' },
  icRowLink: { en: 'Link', de: 'Link' },
  icGuestsMore: { en: '+{n} more', de: '+{n} weitere' },
  icGuestsFewer: { en: 'Show fewer', de: 'Weniger zeigen' },
  icNotesAll: { en: 'Show all', de: 'Alles zeigen' },
  icNotesLess: { en: 'Show less', de: 'Weniger zeigen' },
  icWas: { en: 'was', de: 'vorher' },
  icNow: { en: 'now', de: 'jetzt' },
  icChanged: { en: 'changed', de: 'geändert' },
  icNewLink: { en: 'new link', de: 'neuer Link' },
  icZoneUnknown: {
    en: 'The invitation names no usable time zone. The time is shown as if it were in yours.',
    de: 'Die Einladung nennt keine brauchbare Zeitzone. Die Zeit wird so angezeigt, als wäre sie in deiner.'
  },
  icJoinProvider: { en: 'Join {provider} meeting', de: 'An {provider}-Besprechung teilnehmen' },
  icJoinPlain: { en: 'Join meeting', de: 'An Besprechung teilnehmen' },
  icJoinFromText: {
    en: 'Found in the description. Only links to known meeting services become a Join button.',
    de: 'In der Beschreibung gefunden. Nur Links zu bekannten Besprechungsdiensten werden zum Teilnehmen-Knopf.'
  },
  icJoinUnknown: {
    en: 'This link is not from a known meeting service, so there is no Join button. It stays plain text: copy it if you trust it.',
    de: 'Dieser Link stammt von keinem bekannten Besprechungsdienst, deshalb gibt es keinen Teilnehmen-Knopf. Er bleibt reiner Text: kopiere ihn, wenn du ihm vertraust.'
  },
  icDayHeading: { en: 'Your {day}', de: 'Dein {day}' },
  icDayThis: { en: 'this event', de: 'dieser Termin' },
  icDayClashes: {
    en: 'Clashes with {event}, {time}',
    de: 'Überschneidet sich mit {event}, {time}'
  },
  icDayClashWord: { en: 'clashes', de: 'überschneidet sich' },
  icWeekHeading: { en: 'Your week', de: 'Deine Woche' },
  icWeekHeadingTwo: { en: 'Your two weeks', de: 'Deine zwei Wochen' },
  icWeekFree: { en: 'free', de: 'frei' },
  icWeekOne: { en: '1 event', de: '1 Termin' },
  icWeekCount: { en: '{n} events', de: '{n} Termine' },
  icWeekInEvent: { en: 'part of this event', de: 'Teil dieses Termins' },
  icWeekNoTitle: { en: '(No title)', de: '(Ohne Titel)' },
  icWeekAllDay: { en: 'all day', de: 'ganztägig' },
  icWeekNoneDay: {
    en: 'Nothing in your calendar on this day',
    de: 'An diesem Tag steht nichts in deinem Kalender'
  },
  icWeekNoneDays: {
    en: 'Nothing in your calendar on these days',
    de: 'An diesen Tagen steht nichts in deinem Kalender'
  },
  icWeekBusyDayOne: {
    en: '1 event of yours is on this day: {list}.',
    de: '1 Termin von dir liegt an diesem Tag: {list}.'
  },
  icWeekBusyDay: {
    en: '{n} events of yours are on this day: {list}.',
    de: '{n} Termine von dir liegen an diesem Tag: {list}.'
  },
  icWeekBusyDaysOne: {
    en: '1 event of yours is on these days: {list}.',
    de: '1 Termin von dir liegt an diesen Tagen: {list}.'
  },
  icWeekBusyDays: {
    en: '{n} events of yours are on these days: {list}.',
    de: '{n} Termine von dir liegen an diesen Tagen: {list}.'
  },
  icWeekMore: { en: 'And {n} more.', de: 'Und {n} weitere.' },
  icWeekBeyond: {
    en: 'The event runs {n} more days than shown.',
    de: 'Der Termin dauert {n} Tage länger als gezeigt.'
  },
  icDayFree: { en: 'Free at this time', de: 'Zu dieser Zeit frei' },
  icAccept: { en: 'Accept', de: 'Zusagen' },
  icMaybe: { en: 'Maybe', de: 'Vielleicht' },
  icDecline: { en: 'Decline', de: 'Absagen' },
  icMore: { en: 'More', de: 'Mehr' },
  icTell: { en: '{organizer} gets your answer.', de: '{organizer} erhält deine Antwort.' },
  icTellServer: {
    en: 'Your calendar server sends your answer to {organizer}.',
    de: 'Dein Kalenderserver sendet deine Antwort an {organizer}.'
  },
  icTellSilent: {
    en: '{organizer} is not told about your answer.',
    de: '{organizer} erfährt nichts von deiner Antwort.'
  },
  icTellCalendar: {
    en: 'Accept or Maybe puts it in {calendar}.',
    de: 'Bei Zusagen oder Vielleicht kommt der Termin in {calendar}.'
  },
  icTellCalendarRemembered: {
    en: 'Accept or Maybe puts it in {calendar}, the calendar this account used last time.',
    de: 'Bei Zusagen oder Vielleicht kommt der Termin in {calendar}, den Kalender, den dieses Konto zuletzt genutzt hat.'
  },
  icTellStays: { en: 'The event stays in {calendar}.', de: 'Der Termin bleibt in {calendar}.' },
  icTellSeries: {
    en: 'Your answer covers the whole series.',
    de: 'Deine Antwort gilt für die ganze Serie.'
  },
  icNoCalendar: {
    en: 'There is no calendar you can write to, so Accept and Maybe cannot add the event.',
    de: 'Es gibt keinen Kalender mit Schreibzugriff, deshalb können Zusagen und Vielleicht den Termin nicht eintragen.'
  },
  icMenuSilent: {
    en: 'Answer without telling {organizer}',
    de: 'Antworten, ohne {organizer} zu benachrichtigen'
  },
  icMenuComment: { en: 'Add a comment', de: 'Kommentar hinzufügen' },
  icMenuPutIn: { en: 'Put it in', de: 'Eintragen in' },
  icMenuReadOnly: { en: 'read-only', de: 'schreibgeschützt' },
  icMenuOnly: { en: 'Only this one · {date}', de: 'Nur diesen Termin · {date}' },
  icOnlyNote: {
    en: 'Answering only {date}. The rest of the series keeps your earlier answer.',
    de: 'Antwort nur für {date}. Der Rest der Serie behält deine frühere Antwort.'
  },
  icWholeSeries: { en: 'Whole series', de: 'Ganze Serie' },
  icOnlyDate: { en: 'only {date}', de: 'nur {date}' },
  icOtherAnswers: { en: 'Answered differently:', de: 'Anders beantwortet:' },
  icMenuAnswerAs: { en: 'Answer as', de: 'Antworten als' },
  icAsChosen: { en: 'You answer as {address}.', de: 'Du antwortest als {address}.' },
  icAsThrough: {
    en: 'This invitation went to {through}. You answer as {address}.',
    de: 'Diese Einladung ging an {through}. Du antwortest als {address}.'
  },
  icAsNotGuest: {
    en: 'None of your addresses is among the guests. You answer as {address}.',
    de: 'Keine deiner Adressen steht bei den Gästen. Du antwortest als {address}.'
  },
  icAsChange: {
    en: 'Change it under More › Answer as.',
    de: 'Ändern unter Mehr › Antworten als.'
  },
  icMenuPropose: { en: 'Propose a new time', de: 'Neue Zeit vorschlagen' },
  icMenuLater: { en: 'later', de: 'später' },
  icCommentLabel: {
    en: 'Comment for {organizer} (optional)',
    de: 'Kommentar für {organizer} (optional)'
  },
  icOpenInCalendar: { en: 'Open in calendar', de: 'Im Kalender öffnen' },
  icChangeAnswer: { en: 'Change answer', de: 'Antwort ändern' },
  icKeepAnswer: { en: 'Keep my answer', de: 'Antwort behalten' },
  icShowDeclined: { en: 'Show in Declined', de: 'In Abgelehnt zeigen' },
  icSendNow: { en: 'Send my answer now', de: 'Antwort jetzt senden' },
  icUndo: { en: 'Undo', de: 'Rückgängig' },
  icTryAgain: { en: 'Try again', de: 'Erneut versuchen' },
  icHeldAccepted: { en: 'Accepted', de: 'Zugesagt' },
  icHeldMaybe: { en: 'Maybe', de: 'Vielleicht' },
  icHeldDeclined: { en: 'Declined', de: 'Abgesagt' },
  icHeldGoes: { en: 'reply goes out in {s} s', de: 'Antwort geht in {s} s raus' },
  icHeldApplies: { en: 'applies in {s} s', de: 'gilt in {s} s' },
  icInCalendar: { en: 'in {calendar}', de: 'in {calendar}' },
  icToastAccepted: {
    en: 'Accepted {title}. {organizer} hears in {s} s.',
    de: '{title} zugesagt. {organizer} erfährt es in {s} s.'
  },
  icToastMaybe: {
    en: 'Maybe for {title}. {organizer} hears in {s} s.',
    de: 'Vielleicht für {title}. {organizer} erfährt es in {s} s.'
  },
  icToastDeclined: {
    en: 'Declined {title}. {organizer} hears in {s} s.',
    de: '{title} abgesagt. {organizer} erfährt es in {s} s.'
  },
  icToastSilent: {
    en: 'Your answer for {title} applies in {s} s. Nobody is told.',
    de: 'Deine Antwort für {title} gilt in {s} s. Niemand wird benachrichtigt.'
  },
  icToastDone: { en: 'Your answer is saved', de: 'Deine Antwort ist gespeichert' },
  icYouAccepted: { en: 'You accepted', de: 'Du hast zugesagt' },
  icYouMaybe: { en: 'You said maybe', de: 'Du hast vielleicht gesagt' },
  icYouDeclined: { en: 'You declined', de: 'Du hast abgesagt' },
  icShownTentative: { en: 'shown as tentative', de: 'als vorläufig angezeigt' },
  icMovedToDeclined: {
    en: 'moved to Declined in your calendar',
    de: 'in Abgelehnt verschoben'
  },
  icToldAt: {
    en: '{organizer} was told at {time}',
    de: '{organizer} wurde um {time} benachrichtigt'
  },
  icReplyWaiting: {
    en: 'the reply to {organizer} is waiting to be sent',
    de: 'die Antwort an {organizer} wartet auf den Versand'
  },
  icToldByServer: {
    en: 'your calendar server tells {organizer}',
    de: 'dein Kalenderserver benachrichtigt {organizer}'
  },
  icNotTold: { en: '{organizer} was not told', de: '{organizer} wurde nicht benachrichtigt' },
  icReplyFailed: {
    en: 'Your answer could not be sent: the mail server did not accept it ({reason}). Your calendar keeps your answer; {organizer} does not know it yet.',
    de: 'Deine Antwort konnte nicht gesendet werden: Der Mailserver hat sie nicht angenommen ({reason}). Dein Kalender behält deine Antwort; {organizer} weiß sie noch nicht.'
  },
  icReplyNotSent: {
    en: 'Your answer could not be sent ({reason}). Your calendar keeps your answer; {organizer} does not know it yet.',
    de: 'Deine Antwort konnte nicht gesendet werden ({reason}). Dein Kalender behält deine Antwort; {organizer} weiß sie noch nicht.'
  },
  icReplyFailedNoReason: {
    en: 'Your answer could not be sent. Your calendar keeps your answer; {organizer} does not know it yet.',
    de: 'Deine Antwort konnte nicht gesendet werden. Dein Kalender behält deine Antwort; {organizer} weiß sie noch nicht.'
  },
  icAnswerFailed: {
    en: 'Your answer was not saved: {reason}',
    de: 'Deine Antwort wurde nicht gespeichert: {reason}'
  },
  icOutdated: {
    en: 'A newer version of this invitation arrived on {date}. Answer there.',
    de: 'Eine neuere Version dieser Einladung kam am {date}. Antworte dort.'
  },
  icGoToNewer: { en: 'Go to the newer email', de: 'Zur neueren E-Mail' },
  icOutdatedPlain: {
    en: 'A newer version of this invitation exists. Answer there.',
    de: 'Es gibt eine neuere Version dieser Einladung. Antworte dort.'
  },
  icTimeChanged: {
    en: 'The time changed, so {organizer} needs your answer again. Your calendar already shows the new time, marked as not answered.',
    de: 'Die Zeit hat sich geändert, deshalb braucht {organizer} deine Antwort noch einmal. Dein Kalender zeigt schon die neue Zeit, als unbeantwortet markiert.'
  },
  icTimeChangedAsk: {
    en: 'The time changed, so {organizer} needs your answer again.',
    de: 'Die Zeit hat sich geändert, deshalb braucht {organizer} deine Antwort noch einmal.'
  },
  icNoNewAnswer: {
    en: 'No new answer needed. Your calendar has {what}.',
    de: 'Keine neue Antwort nötig. Dein Kalender hat schon {what}.'
  },
  icWhatTime: { en: 'the time', de: 'die Zeit' },
  icWhatRepeat: { en: 'the repetition', de: 'die Wiederholung' },
  icWhatTitle: { en: 'the title', de: 'den Titel' },
  icWhatPlace: { en: 'the place', de: 'den Ort' },
  icWhatNotes: { en: 'the notes', de: 'die Notizen' },
  icWhatLink: { en: 'the meeting link', de: 'den Besprechungslink' },
  icNewTime: { en: 'the new time', de: 'die neue Zeit' },
  icNewRepeat: { en: 'the new repetition', de: 'die neue Wiederholung' },
  icNewTitle: { en: 'the new title', de: 'den neuen Titel' },
  icNewPlace: { en: 'the new place', de: 'den neuen Ort' },
  icNewNotes: { en: 'the new notes', de: 'die neuen Notizen' },
  icNewLinkWhat: { en: 'the new meeting link', de: 'den neuen Besprechungslink' },
  icAnd: { en: 'and', de: 'und' },
  icCanceledStill: {
    en: 'It is still in {calendar}. Nobody is told when you remove it.',
    de: 'Er steht noch in {calendar}. Beim Entfernen wird niemand benachrichtigt.'
  },
  icCanceledRemove: { en: 'Remove from calendar', de: 'Aus dem Kalender entfernen' },
  icCanceledRemoved: { en: 'Removed from your calendar', de: 'Aus deinem Kalender entfernt' },
  icCanceledNotThere: {
    en: 'It is not in your calendar.',
    de: 'Er steht nicht in deinem Kalender.'
  },
  icMismatch: {
    en: 'This email was not sent by the organizer, {organizer}. Forwarded invitations look like this, and so do fake ones. Your answer goes to {organizer}, not to the sender.',
    de: 'Diese E-Mail wurde nicht vom Organisator {organizer} gesendet. So sehen weitergeleitete Einladungen aus, aber auch gefälschte. Deine Antwort geht an {organizer}, nicht an den Absender.'
  },
  icSeriesMissing: {
    en: 'The series this meeting belongs to is not in your calendar, so Noctua cannot place it there. You can answer this one meeting; ask {organizer} for the series invitation.',
    de: 'Die Serie zu diesem Termin ist nicht in deinem Kalender, deshalb kann Noctua ihn dort nicht einordnen. Du kannst auf diesen einen Termin antworten; bitte {organizer} um die Serieneinladung.'
  },
  icReplyAccepted: { en: '{name} accepted', de: '{name} hat zugesagt' },
  icReplyMaybe: { en: '{name} said maybe', de: '{name} hat vielleicht gesagt' },
  icReplyDeclined: { en: '{name} declined', de: '{name} hat abgesagt' },
  icReplyApplied: { en: 'Noted in your event.', de: 'Im Termin vermerkt.' },
  icReplyIgnored: {
    en: 'Not noted: the sender is not this guest, or the event is not in your calendar.',
    de: 'Nicht vermerkt: Der Absender ist nicht dieser Gast, oder der Termin ist nicht in deinem Kalender.'
  },
  icProposalNote: {
    en: 'To agree, change the time of the event in your calendar.',
    de: 'Um zuzustimmen, ändere die Zeit des Termins in deinem Kalender.'
  },
  icFailed: { en: 'That did not work: {reason}', de: 'Das hat nicht geklappt: {reason}' },

  // ── Receiving: the Declined list ──
  dcTitle: { en: 'Declined', de: 'Abgelehnt' },
  dcEntry: { en: 'Declined {n}', de: 'Abgelehnt {n}' },
  dcExplain: {
    en: 'Events you declined. They are not in your calendar, free/busy or reminders, and nobody sees them. Each one stays here until 30 days after it took place.',
    de: 'Termine, die du abgesagt hast. Sie stehen nicht in deinem Kalender, nicht in Frei/Gebucht und erinnern nicht. Jeder bleibt hier bis 30 Tage nach dem Termin.'
  },
  dcEmptyList: { en: 'Nothing declined.', de: 'Nichts abgelehnt.' },
  dcColEvent: { en: 'Event', de: 'Termin' },
  dcColWhen: { en: 'When', de: 'Wann' },
  dcColOrganizer: { en: 'Organizer', de: 'Organisation' },
  dcColDeclined: { en: 'Declined on', de: 'Abgesagt am' },
  dcSeries: { en: 'series', de: 'Serie' },
  dcRestore: { en: 'Restore', de: 'Wiederherstellen' },
  dcRestoreAccept: {
    en: 'Accept and tell {organizer}',
    de: 'Zusagen und {organizer} benachrichtigen'
  },
  dcRestoreMaybe: {
    en: 'Maybe and tell {organizer}',
    de: 'Vielleicht und {organizer} benachrichtigen'
  },
  dcRestoreSilent: {
    en: 'Restore without telling anyone',
    de: 'Wiederherstellen, ohne jemanden zu benachrichtigen'
  },
  dcDeleteNow: { en: 'Delete now', de: 'Jetzt löschen' },
  dcEmpty: { en: 'Empty Declined', de: 'Abgelehnt leeren' },
  dcEmptyConfirm: { en: 'Delete all {n}?', de: 'Alle {n} löschen?' },
  dcEmptyYes: { en: 'Delete all', de: 'Alle löschen' },
  dcCancel: { en: 'Cancel', de: 'Abbrechen' },
  dcRestored: { en: 'Back in your calendar', de: 'Wieder in deinem Kalender' },
  dcHeldAccept: {
    en: 'Comes back in {s} s. {organizer} hears that you accept.',
    de: 'Kommt in {s} s zurück. {organizer} erfährt, dass du zusagst.'
  },
  dcHeldMaybe: {
    en: 'Comes back in {s} s. {organizer} hears "maybe".',
    de: 'Kommt in {s} s zurück. {organizer} erfährt „vielleicht“.'
  },
  dcHeldSilent: {
    en: 'Comes back in {s} s. Nobody is told.',
    de: 'Kommt in {s} s zurück. Niemand wird benachrichtigt.'
  },
  dcRestoreNow: { en: 'Restore now', de: 'Jetzt wiederherstellen' },
  dcRestoreFailed: { en: 'Not restored: {reason}', de: 'Nicht wiederhergestellt: {reason}' },
  dcBack: { en: 'Back to the calendar', de: 'Zurück zum Kalender' }
} as const
