/**
 * The mail a guest reads when Noctua sends an invitation, an update, a
 * cancellation or an answer: subject, plain text and HTML, in German or
 * English. Pure: no database, no clock.
 *
 * The HTML is built for mail programs, not browsers: tables and inline
 * styles (Outlook renders with Word), system fonts, no images, no scripts,
 * nothing loaded from the network. Dark mode is a `prefers-color-scheme`
 * block that clients without support ignore. Every value from an event is
 * HTML-escaped; the only link is the video call address, and only over https.
 */

export type MailLang = 'de' | 'en'
export type MailLook = 'paper' | 'quiet' | 'letter'
export type ReplyPartstat = 'ACCEPTED' | 'TENTATIVE' | 'DECLINED'

export interface MailPerson {
  name: string | null
  email: string
}

export interface MailWhen {
  /** Date, or date range for events over several days */
  date: string
  /** Time range with the zone abbreviation; null for all-day events */
  time: string | null
  /** "Time zone: Berlin (Europe/Berlin)"; null for all-day events and UTC */
  zone: string | null
}

export interface MailEvent {
  title: string | null
  when: MailWhen | null
  location: string | null
  /** Video call address */
  link: string | null
  repeats: string | null
}

/** What changed in an update, with the previous value for the reader. */
export interface MailChanges {
  /** Previous date and time on one line */
  when?: string
  title?: string | null
  location?: string | null
  link?: string | null
  /** Notes changed; their old text is not repeated */
  notes?: true
}

export type InviteMail =
  | {
      kind: 'invite' | 'cancel'
      event: MailEvent
      organizer: MailPerson
      guests: string[]
      notes: string | null
      message: string | null
      /**
       * An invitation sent again to a guest who has not answered ('reminder'),
       * or the event sent to someone who is not a guest ('info', METHOD:PUBLISH)
       */
      variant?: 'reminder' | 'info'
    }
  | {
      kind: 'update'
      event: MailEvent
      organizer: MailPerson
      guests: string[]
      notes: string | null
      message: string | null
      changes: MailChanges
      /** The schedule changed, so guests are asked to answer again */
      needsAnswer: boolean
    }
  | {
      kind: 'reply'
      event: MailEvent
      attendee: MailPerson
      partstat: ReplyPartstat
      comment: string | null
    }
  | {
      /** A guest proposes another time (METHOD:COUNTER); `event.when` is the time as it stands */
      kind: 'proposal'
      event: MailEvent
      attendee: MailPerson
      proposed: MailWhen
      comment: string | null
    }
  | {
      /** The organizer keeps the time a guest wanted changed (METHOD:DECLINECOUNTER) */
      kind: 'keep'
      event: MailEvent
      organizer: MailPerson
      comment: string | null
    }

/** The short mails: one person says one thing about an event. */
type ShortMail = Extract<InviteMail, { kind: 'reply' | 'proposal' | 'keep' }>
type LongMail = Exclude<InviteMail, ShortMail>

function isShort(mail: InviteMail): mail is ShortMail {
  return mail.kind === 'reply' || mail.kind === 'proposal' || mail.kind === 'keep'
}

/** Who speaks in a short mail. */
function speakerOf(mail: ShortMail): MailPerson {
  return mail.kind === 'keep' ? mail.organizer : mail.attendee
}

export interface RenderedMail {
  subject: string
  text: string
  html: string
}

// --- Looks -------------------------------------------------------------------------------

const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
const SERIF = "Georgia, 'Times New Roman', Times, serif"

interface Palette {
  bg: string
  sheet: string
  ink: string
  body: string
  muted: string
  line: string
  acc: string
  tint: string
  ok: string
  maybe: string
  no: string
}

interface Look {
  head: string
  /** Bordered sheet on a tinted page; false = plain page */
  card: boolean
  light: Palette
  dark: Palette
}

const LOOKS: Record<MailLook, Look> = {
  paper: {
    head: SERIF,
    card: true,
    light: {
      bg: '#f4f1ea',
      sheet: '#fdfcf8',
      ink: '#17150f',
      body: '#26221a',
      muted: '#655e50',
      line: '#dad4c6',
      acc: '#b03a23',
      tint: '#f6f2e9',
      ok: '#2f6b3a',
      maybe: '#7d5300',
      no: '#b03a23'
    },
    dark: {
      bg: '#17150f',
      sheet: '#201d17',
      ink: '#ece6d8',
      body: '#ddd6c6',
      muted: '#a69d8e',
      line: '#3d382e',
      acc: '#e47a5f',
      tint: '#29251e',
      ok: '#86c08f',
      maybe: '#d9b062',
      no: '#e47a5f'
    }
  },
  quiet: {
    head: SANS,
    card: true,
    light: {
      bg: '#f2f3f5',
      sheet: '#ffffff',
      ink: '#1b1d21',
      body: '#2b2f36',
      muted: '#5b6370',
      line: '#dfe2e6',
      acc: '#0f5ea8',
      tint: '#f5f7fa',
      ok: '#22663a',
      maybe: '#835400',
      no: '#a3321f'
    },
    dark: {
      bg: '#121417',
      sheet: '#1c1f24',
      ink: '#e6e8eb',
      body: '#d8dbdf',
      muted: '#9ca3ac',
      line: '#343941',
      acc: '#6aa8ec',
      tint: '#23272d',
      ok: '#7cc48a',
      maybe: '#e0b45a',
      no: '#ef8a74'
    }
  },
  letter: {
    head: SANS,
    card: false,
    light: {
      bg: '#ffffff',
      sheet: '#ffffff',
      ink: '#1f1f1f',
      body: '#262626',
      muted: '#5f5f5f',
      line: '#dcdcdc',
      acc: '#1f1f1f',
      tint: '#ffffff',
      ok: '#22663a',
      maybe: '#835400',
      no: '#a3321f'
    },
    dark: {
      bg: '#1b1b1b',
      sheet: '#1b1b1b',
      ink: '#ebebeb',
      body: '#dedede',
      muted: '#a8a8a8',
      line: '#3a3a3a',
      acc: '#ebebeb',
      tint: '#1b1b1b',
      ok: '#7cc48a',
      maybe: '#e0b45a',
      no: '#ef8a74'
    }
  }
}

// --- Copy --------------------------------------------------------------------------------

type ChangedField = 'when' | 'title' | 'location' | 'link' | 'notes'

interface Copy {
  when: string
  where: string
  video: string
  guests: string
  repeats: string
  notes: string
  from: string
  before: string
  changed: string
  none: string
  regarding: string
  untitled: string
  kicker: Record<
    'invite' | 'update' | 'cancel' | 'reply' | 'reminder' | 'info' | 'proposal',
    string
  >
  subject: Record<
    'invite' | 'update' | 'cancel' | ReplyPartstat | 'reminder' | 'info' | 'proposal' | 'keep',
    string
  >
  proposed: string
  reminderBanner: string
  infoFoot: string
  proposalFoot: string
  keepFoot: string
  proposes: (name: string) => string
  keeps: (name: string) => string
  answerTitle: string
  infoTitle: string
  answer: string
  updateKeeps: string
  cancelInfo: string
  cancelBanner: string
  answerAgain: string
  answerStands: string
  field: Record<ChangedField, string>
  /** "Time and place changed." */
  changedLine: (fields: string[]) => string
  messageFrom: (name: string) => string
  commentFrom: (name: string) => string
  replyInfo: (name: string) => string
  status: Record<ReplyPartstat, (name: string) => string>
}

const list = (items: string[], and: string): string =>
  items.length <= 1
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

const COPY: Record<MailLang, Copy> = {
  en: {
    when: 'When',
    where: 'Where',
    video: 'Video call',
    guests: 'Guests',
    repeats: 'Repeats',
    notes: 'Notes',
    from: 'From',
    before: 'Before',
    changed: 'Changed',
    none: 'none',
    regarding: 'Event',
    untitled: '(no title)',
    kicker: {
      invite: 'Invitation',
      update: 'Updated invitation',
      cancel: 'Canceled',
      reply: 'Answer',
      reminder: 'Reminder',
      info: 'For your information',
      proposal: 'Proposal'
    },
    subject: {
      invite: 'Invitation',
      update: 'Updated invitation',
      cancel: 'Canceled event',
      ACCEPTED: 'Accepted',
      TENTATIVE: 'Maybe',
      DECLINED: 'Declined',
      reminder: 'Reminder',
      info: 'For your information',
      proposal: 'New time proposed',
      keep: 'Time stays'
    },
    proposed: 'Proposed',
    reminderBanner: 'This invitation is still waiting for your answer.',
    infoFoot:
      'Open the attached invite.ics to add the event to your calendar. You are not asked to answer, and you will not get updates.',
    proposalFoot:
      'The attached calendar proposal lets your calendar show the new time. Nothing changes unless you accept it.',
    keepFoot: 'The event stays in your calendar as it is. Your answer still stands.',
    proposes: (name) => `${name} proposes a new time.`,
    keeps: (name) => `${name} keeps the time.`,
    answerTitle: 'How to answer',
    infoTitle: 'In your calendar',
    answer:
      'Use the Accept, Maybe or Decline buttons your mail program shows with this invitation. If it shows none, open the attached invite.ics to add the event to your calendar. Your calendar shows the time in your own time zone.',
    updateKeeps:
      'Your mail program offers to update the event in your calendar, or does so on its own. Your answer still stands, so there is nothing else to do.',
    cancelInfo:
      'Your mail program offers to remove the event from your calendar, or does so on its own.',
    cancelBanner: 'This event will not take place.',
    answerAgain: 'Please answer again.',
    answerStands: 'Your answer still stands.',
    field: {
      when: 'time',
      title: 'title',
      location: 'place',
      link: 'video call',
      notes: 'notes'
    },
    changedLine: (fields) => `${capital(list(fields, 'and'))} changed.`,
    messageFrom: (name) => `Message from ${name}`,
    commentFrom: (name) => `Comment from ${name}`,
    replyInfo: (name) => `The attached calendar reply lets your calendar record ${name}'s answer.`,
    status: {
      ACCEPTED: (name) => `${name} accepted.`,
      TENTATIVE: (name) => `${name} answered maybe.`,
      DECLINED: (name) => `${name} declined.`
    }
  },
  de: {
    when: 'Wann',
    where: 'Ort',
    video: 'Videoanruf',
    guests: 'Gäste',
    repeats: 'Wiederholung',
    notes: 'Notizen',
    from: 'Von',
    before: 'Vorher',
    changed: 'Geändert',
    none: 'keiner',
    regarding: 'Termin',
    untitled: '(ohne Titel)',
    kicker: {
      invite: 'Einladung',
      update: 'Geänderte Einladung',
      cancel: 'Abgesagt',
      reply: 'Antwort',
      reminder: 'Erinnerung',
      info: 'Zur Information',
      proposal: 'Vorschlag'
    },
    subject: {
      invite: 'Einladung',
      update: 'Aktualisierte Einladung',
      cancel: 'Termin abgesagt',
      ACCEPTED: 'Zugesagt',
      TENTATIVE: 'Vielleicht',
      DECLINED: 'Abgesagt',
      reminder: 'Erinnerung',
      info: 'Zur Information',
      proposal: 'Neue Zeit vorgeschlagen',
      keep: 'Zeit bleibt'
    },
    proposed: 'Vorgeschlagen',
    reminderBanner: 'Diese Einladung wartet noch auf eine Antwort.',
    infoFoot:
      'Über die angehängte Datei invite.ics lässt sich der Termin in den Kalender übernehmen. Eine Antwort wird nicht erwartet, Aktualisierungen folgen nicht.',
    proposalFoot:
      'Über den angehängten Kalendervorschlag zeigt der Kalender die neue Zeit. Es ändert sich nichts, solange der Vorschlag nicht angenommen wird.',
    keepFoot: 'Der Termin bleibt im Kalender, wie er ist. Die bisherige Antwort bleibt gültig.',
    proposes: (name) => `${name} schlägt eine neue Zeit vor.`,
    keeps: (name) => `${name} bleibt bei der Zeit.`,
    answerTitle: 'Antworten',
    infoTitle: 'Im Kalender',
    answer:
      'Mit den Schaltflächen Zusagen, Vielleicht oder Absagen, die das Mailprogramm zu dieser Einladung anzeigt. Zeigt es keine, lässt sich der Termin über die angehängte Datei invite.ics in den Kalender übernehmen. Der Kalender zeigt die Zeit in der eigenen Zeitzone.',
    updateKeeps:
      'Das Mailprogramm bietet an, den Termin im Kalender zu aktualisieren, oder erledigt das selbst. Die bisherige Antwort bleibt gültig, sonst ist nichts zu tun.',
    cancelInfo:
      'Das Mailprogramm bietet an, den Termin aus dem Kalender zu entfernen, oder erledigt das selbst.',
    cancelBanner: 'Dieser Termin findet nicht statt.',
    answerAgain: 'Bitte erneut antworten.',
    answerStands: 'Die bisherige Antwort bleibt gültig.',
    field: {
      when: 'Zeit',
      title: 'Titel',
      location: 'Ort',
      link: 'Videoanruf',
      notes: 'Notizen'
    },
    changedLine: (fields) =>
      `${list(fields, 'und')} ${fields.length === 1 && fields[0] !== 'Notizen' ? 'hat' : 'haben'} sich geändert.`,
    messageFrom: (name) => `Nachricht von ${name}`,
    commentFrom: (name) => `Kommentar von ${name}`,
    replyInfo: (name) =>
      `Über die angehängte Kalenderantwort übernimmt der Kalender die Antwort von ${name}.`,
    status: {
      ACCEPTED: (name) => `${name} hat zugesagt.`,
      TENTATIVE: (name) => `${name} hat mit Vielleicht geantwortet.`,
      DECLINED: (name) => `${name} hat abgesagt.`
    }
  }
}

// --- Helpers -----------------------------------------------------------------------------

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ESCAPES[c])
}

const oneLine = (value: string): string => value.replace(/[\r\n]+/g, ' ').trim()

/** Line breaks only as CRLF, as mail bodies need them. */
const mailText = (value: string): string => value.replace(/\r\n?|\n/g, '\r\n')

const displayName = (p: MailPerson): string => p.name?.trim() || p.email

/** First name for "Message from Mara"; the address when there is no name. */
const firstName = (p: MailPerson): string => p.name?.trim().split(/\s+/)[0] || p.email

/** A link may only point to an https address; anything else is shown as plain text. */
export function httpsUrl(value: string | null): string | null {
  if (!value) return null
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

function changedFields(changes: MailChanges): ChangedField[] {
  const order: ChangedField[] = ['when', 'title', 'location', 'link', 'notes']
  return order.filter((f) => f in changes)
}

/** The word for what a long mail is: its kind, or what an invitation is sent as. */
function labelOf(mail: LongMail): 'invite' | 'update' | 'cancel' | 'reminder' | 'info' {
  return mail.kind === 'invite' && mail.variant ? mail.variant : mail.kind
}

/** The sentence a short mail opens with. */
function statementOf(mail: ShortMail, t: Copy): string {
  const name = displayName(speakerOf(mail))
  if (mail.kind === 'proposal') return t.proposes(name)
  if (mail.kind === 'keep') return t.keeps(name)
  return t.status[mail.partstat](name)
}

function subjectOf(mail: InviteMail, t: Copy): string {
  const prefix =
    mail.kind === 'reply'
      ? t.subject[mail.partstat]
      : isShort(mail)
        ? t.subject[mail.kind]
        : t.subject[labelOf(mail)]
  const title = oneLine(mail.event.title ?? '').slice(0, 200)
  return `${prefix}: ${title || t.untitled}`
}

function bannerOf(mail: InviteMail, t: Copy): { strong: string; rest: string | null } | null {
  if (mail.kind === 'cancel') return { strong: t.cancelBanner, rest: null }
  if (mail.kind === 'invite' && mail.variant === 'reminder')
    return { strong: t.reminderBanner, rest: null }
  if (mail.kind !== 'update') return null
  const fields = changedFields(mail.changes).map((f) => t.field[f])
  if (fields.length === 0) return null
  return {
    strong: t.changedLine(fields),
    rest: mail.needsAnswer ? t.answerAgain : t.answerStands
  }
}

function footOf(mail: InviteMail, t: Copy): [string, string] {
  if (mail.kind === 'reply') return [t.infoTitle, t.replyInfo(firstName(mail.attendee))]
  if (mail.kind === 'proposal') return [t.infoTitle, t.proposalFoot]
  if (mail.kind === 'keep') return [t.infoTitle, t.keepFoot]
  if (mail.kind === 'invite' && mail.variant === 'info') return [t.infoTitle, t.infoFoot]
  if (mail.kind === 'cancel') return [t.infoTitle, t.cancelInfo]
  if (mail.kind === 'update' && !mail.needsAnswer) return [t.infoTitle, t.updateKeeps]
  return [t.answerTitle, t.answer]
}

const whenLine = (when: MailWhen): string => (when.time ? `${when.date}, ${when.time}` : when.date)

// --- Plain text --------------------------------------------------------------------------

function renderText(mail: InviteMail, t: Copy): string {
  const out: string[] = []
  const event = mail.event
  const title = event.title?.trim() || t.untitled
  if (isShort(mail)) {
    out.push(statementOf(mail, t), '')
    if (mail.comment) out.push(`${t.commentFrom(firstName(speakerOf(mail)))}:`, mail.comment, '')
    out.push(`${t.regarding}: ${title}`)
    if (mail.kind === 'proposal') {
      out.push(`${t.proposed}: ${whenLine(mail.proposed)}`)
      if (mail.proposed.zone) out.push(`  ${mail.proposed.zone}`)
      if (event.when) out.push(`  ${t.before}: ${whenLine(event.when)}`)
    } else if (event.when) out.push(`${t.when}: ${whenLine(event.when)}`)
    if (event.location) out.push(`${t.where}: ${event.location}`)
    out.push('', footOf(mail, t)[1])
    return mailText(out.join('\n'))
  }
  out.push(`${t.kicker[labelOf(mail)]}: ${title}`)
  out.push(`${t.from} ${displayName(mail.organizer)} <${mail.organizer.email}>`, '')
  const banner = bannerOf(mail, t)
  if (banner) out.push([banner.strong, banner.rest].filter(Boolean).join(' '), '')
  if (mail.message) out.push(`${t.messageFrom(firstName(mail.organizer))}:`, mail.message, '')
  const changes: MailChanges = mail.kind === 'update' ? mail.changes : {}
  const before = (value: string | null | undefined): string =>
    `  ${t.before}: ${value?.trim() || t.none}`
  if ('title' in changes) out.push(before(changes.title))
  if (event.when) {
    out.push(`${t.when}: ${whenLine(event.when)}`)
    if (event.when.zone) out.push(`  ${event.when.zone}`)
  }
  if (changes.when) out.push(before(changes.when))
  if (event.repeats) out.push(`${t.repeats}: ${event.repeats}`)
  if (event.location) out.push(`${t.where}: ${event.location}`)
  else if ('location' in changes) out.push(`${t.where}: ${t.none}`)
  if ('location' in changes) out.push(before(changes.location))
  if (event.link) out.push(`${t.video}: ${event.link}`)
  else if ('link' in changes) out.push(`${t.video}: ${t.none}`)
  if ('link' in changes) out.push(before(changes.link))
  if (mail.guests.length > 0) out.push(`${t.guests}: ${mail.guests.join(', ')}`)
  if (mail.notes) out.push('', `${t.notes}:`, mail.notes)
  const [footTitle, footBody] = footOf(mail, t)
  out.push('', `${footTitle}: ${footBody}`)
  return mailText(out.join('\n'))
}

// --- HTML --------------------------------------------------------------------------------

function renderHtml(mail: InviteMail, t: Copy, lang: MailLang, look: MailLook): string {
  const theme = LOOKS[look]
  const c = theme.light
  const d = theme.dark
  const font = `font-family:${SANS};`
  const esc = escapeHtml
  const lines = (value: string): string => esc(value).replace(/\r\n?|\n/g, '<br>')
  const headWeight = theme.head === SERIF ? 400 : 600
  const event = mail.event
  const title = event.title?.trim() || t.untitled

  const row = (label: string, valueHtml: string): string => `
<tr>
<td class="s-muted s-line" valign="top" width="120" style="${font}width:120px;padding:12px 16px 12px 0;border-top:1px solid ${c.line};font-size:14px;line-height:20px;color:${c.muted};">${esc(label)}</td>
<td class="s-body s-line" valign="top" style="${font}padding:12px 0;border-top:1px solid ${c.line};font-size:16px;line-height:24px;color:${c.body};">${valueHtml}</td>
</tr>`
  const before = (value: string | null | undefined): string =>
    `<div class="s-muted" style="${font}font-size:14px;line-height:20px;color:${c.muted};margin-top:2px;">${esc(t.before)}: <del>${esc(value?.trim() || t.none)}</del></div>`
  const changedTag = `<span class="s-acc" style="${font}font-size:13px;line-height:20px;font-weight:600;color:${c.acc};">${esc(t.changed)}</span><br>`
  const muted = (value: string): string =>
    `<span class="s-muted" style="color:${c.muted};font-size:14px;line-height:20px;">${esc(value)}</span>`
  const box = (boxTitle: string | null, bodyHtml: string, plain = false): string => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 20px 0;">
<tr><td class="s-tint s-line" style="${font}${plain ? 'padding:0;' : `background-color:${c.tint};border:1px solid ${c.line};padding:14px 16px;`}">
${boxTitle ? `<p class="s-ink" style="margin:0 0 4px 0;font-size:14px;line-height:20px;font-weight:600;color:${c.ink};">${esc(boxTitle)}</p>` : ''}
<div class="s-body" style="font-size:15px;line-height:22px;color:${c.body};">${bodyHtml}</div>
</td></tr></table>`
  const paragraphs = (value: string): string => {
    const parts = value.split(/(?:\r\n?|\n){2,}/)
    return parts
      .map(
        (p, i) =>
          `<p style="margin:${i === parts.length - 1 ? '0' : '0 0 12px 0'};">${lines(p)}</p>`
      )
      .join('')
  }

  const rows: string[] = []
  let head: string
  let messageBlock = ''
  if (isShort(mail)) {
    const speaker = speakerOf(mail)
    // An answer carries its colour and mark; a proposal and its refusal are plain statements
    const [cls, color, mark] =
      mail.kind === 'reply'
        ? {
            ACCEPTED: ['s-ok', c.ok, '✓'],
            TENTATIVE: ['s-maybe', c.maybe, '?'],
            DECLINED: ['s-no', c.no, '✕']
          }[mail.partstat]
        : ['s-ink', c.ink, '']
    const kicker = mail.kind === 'proposal' ? t.kicker.proposal : t.kicker.reply
    head = `<p class="s-muted" style="${font}margin:0 0 6px 0;font-size:14px;line-height:20px;color:${c.muted};">${esc(kicker)} · ${esc(speaker.email)}</p>
<h1 class="${cls}" style="margin:0 0 20px 0;font-family:${theme.head};font-size:24px;line-height:30px;font-weight:${headWeight};color:${color};">${mark ? `<span aria-hidden="true">${mark}&nbsp;</span>` : ''}${esc(statementOf(mail, t))}</h1>`
    rows.push(
      row(
        t.regarding,
        `<strong class="s-ink" style="color:${c.ink};">${esc(title)}</strong>${event.when && mail.kind !== 'proposal' ? `<br>${esc(whenLine(event.when))}` : ''}`
      )
    )
    if (mail.kind === 'proposal') {
      const when = [esc(mail.proposed.date)]
      if (mail.proposed.time) when.push(esc(mail.proposed.time))
      if (mail.proposed.zone) when.push(muted(mail.proposed.zone))
      rows.push(
        row(t.proposed, when.join('<br>') + (event.when ? before(whenLine(event.when)) : ''))
      )
    }
    if (event.location) rows.push(row(t.where, esc(event.location)))
    if (mail.comment) messageBlock = box(t.commentFrom(firstName(speaker)), lines(mail.comment))
  } else {
    const changes: MailChanges = mail.kind === 'update' ? mail.changes : {}
    const mark = (field: ChangedField): string => (field in changes ? changedTag : '')
    head = `<p class="s-acc" style="${font}margin:0 0 6px 0;font-size:14px;line-height:20px;font-weight:600;color:${c.acc};">${esc(t.kicker[labelOf(mail)])}</p>
<h1 class="s-ink" style="margin:0 0 6px 0;font-family:${theme.head};font-size:26px;line-height:32px;font-weight:${headWeight};color:${c.ink};">${esc(title)}</h1>
${'title' in changes ? before(changes.title) : ''}<p class="s-muted" style="${font}margin:${'title' in changes ? '6px' : '0'} 0 20px 0;font-size:14px;line-height:20px;color:${c.muted};">${esc(t.from)} ${esc(displayName(mail.organizer))} · ${esc(mail.organizer.email)}</p>`
    if (event.when) {
      const when = [esc(event.when.date)]
      if (event.when.time) when.push(esc(event.when.time))
      if (event.when.zone) when.push(muted(event.when.zone))
      rows.push(
        row(t.when, mark('when') + when.join('<br>') + (changes.when ? before(changes.when) : ''))
      )
    }
    if (event.repeats) rows.push(row(t.repeats, esc(event.repeats)))
    if (event.location || 'location' in changes)
      rows.push(
        row(
          t.where,
          mark('location') +
            (event.location ? esc(event.location) : muted(t.none)) +
            ('location' in changes ? before(changes.location) : '')
        )
      )
    if (event.link || 'link' in changes) {
      const href = httpsUrl(event.link)
      const linkHtml = !event.link
        ? muted(t.none)
        : href
          ? `<a class="s-acc" href="${esc(href)}" style="color:${c.acc};text-decoration:underline;word-break:break-all;">${esc(event.link)}</a>`
          : esc(event.link)
      rows.push(
        row(t.video, mark('link') + linkHtml + ('link' in changes ? before(changes.link) : ''))
      )
    }
    if (mail.guests.length > 0) rows.push(row(t.guests, esc(mail.guests.join(', '))))
    if (mail.message)
      messageBlock = box(
        look === 'letter' ? null : t.messageFrom(firstName(mail.organizer)),
        paragraphs(mail.message),
        look === 'letter'
      )
  }

  const banner = bannerOf(mail, t)
  const bannerBlock = banner
    ? box(
        null,
        `<strong class="s-ink" style="color:${c.ink};">${esc(banner.strong)}</strong>${banner.rest ? ` ${esc(banner.rest)}` : ''}`
      )
    : ''
  const table = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 20px 0;">${rows.join('')}
<tr><td colspan="2" class="s-line" style="border-top:1px solid ${c.line};font-size:0;line-height:0;">&nbsp;</td></tr></table>`
  const notes =
    !isShort(mail) && mail.notes
      ? `<p class="s-ink" style="${font}margin:0 0 4px 0;font-size:14px;line-height:20px;font-weight:600;color:${c.ink};">${esc(t.notes)}${mail.kind === 'update' && mail.changes.notes ? ` · <span class="s-acc" style="color:${c.acc};">${esc(t.changed)}</span>` : ''}</p>
<p class="s-body" style="${font}margin:0 0 20px 0;font-size:16px;line-height:24px;color:${c.body};">${lines(mail.notes)}</p>`
      : ''
  const [footTitle, footBody] = footOf(mail, t)
  const foot = `<p class="s-muted" style="${font}margin:0;font-size:14px;line-height:21px;color:${c.muted};"><strong class="s-ink" style="color:${c.ink};font-weight:600;">${esc(footTitle)}.</strong> ${esc(footBody)}</p>`

  // "Letter" opens with the personal message, as a letter would
  const parts =
    look === 'letter' && !isShort(mail)
      ? [messageBlock, head, bannerBlock, table, notes, foot]
      : [head, bannerBlock, messageBlock, table, notes, foot]

  const darkCss = `
@media (prefers-color-scheme: dark) {
  .s-bg { background-color: ${d.bg} !important; }
  .s-sheet { background-color: ${d.sheet} !important; }
  .s-tint { background-color: ${d.tint} !important; }
  .s-line { border-color: ${d.line} !important; }
  .s-ink { color: ${d.ink} !important; }
  .s-body { color: ${d.body} !important; }
  .s-muted { color: ${d.muted} !important; }
  .s-acc { color: ${d.acc} !important; }
  .s-ok { color: ${d.ok} !important; }
  .s-maybe { color: ${d.maybe} !important; }
  .s-no { color: ${d.no} !important; }
}`
  const sheetStyle = theme.card
    ? `background-color:${c.sheet};border:1px solid ${c.line};`
    : `background-color:${c.sheet};`
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${esc(subjectOf(mail, t))}</title>
<style>${darkCss}
</style>
</head>
<body class="s-bg" style="margin:0;padding:0;background-color:${c.bg};">
<table role="presentation" class="s-bg" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;background-color:${c.bg};">
<tr><td align="center" style="padding:${theme.card ? '24px 12px' : '16px 12px'};">
<table role="presentation" class="s-sheet${theme.card ? ' s-line' : ''}" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;max-width:600px;${sheetStyle}">
<tr><td style="${font}padding:${theme.card ? '28px' : '8px'};text-align:left;">
${parts.filter(Boolean).join('\n')}
</td></tr></table>
</td></tr></table>
</body>
</html>
`
}

/** Subject, plain text and HTML of a scheduling mail. `look` defaults to Paper. */
export function renderInviteMail(
  mail: InviteMail,
  lang: MailLang,
  look: MailLook = 'paper'
): RenderedMail {
  const t = COPY[lang]
  return {
    subject: subjectOf(mail, t),
    text: renderText(mail, t),
    html: renderHtml(mail, t, lang, look)
  }
}
