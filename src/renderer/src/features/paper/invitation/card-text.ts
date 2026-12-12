import type { InvitationChangeField, InvitationView } from '@shared/invitation-types'
import type { StringKey } from '@renderer/i18n/strings'

/**
 * What the invitation card says and where the day strip draws, as pure
 * functions: the components only lay the results out.
 */

export type Translate = (key: StringKey, vars?: Record<string, string | number>) => string
export type CardLang = 'de' | 'en'

export type Answer = 'ACCEPTED' | 'TENTATIVE' | 'DECLINED'

export function answerOf(value: string | null | undefined): Answer | null {
  return value === 'ACCEPTED' || value === 'TENTATIVE' || value === 'DECLINED' ? value : null
}

/** The answer the card shows as given (never one that is still held). */
export function givenAnswer(inv: InvitationView): Answer | null {
  if (inv.method !== 'REQUEST' || inv.needsNewAnswer) return null
  if (inv.state === 'responded') return answerOf(inv.respondedPartstat)
  return answerOf(inv.localEvent?.myPartstat)
}

export type CardKind =
  | 'invitation'
  | 'update'
  | 'series'
  | 'accepted'
  | 'maybe'
  | 'declined'
  | 'outdated'
  | 'canceled'
  | 'reply'
  | 'proposal'

const ANSWER_KIND: Record<Answer, CardKind> = {
  ACCEPTED: 'accepted',
  TENTATIVE: 'maybe',
  DECLINED: 'declined'
}

export function cardKind(inv: InvitationView): CardKind {
  if (inv.method === 'CANCEL') return 'canceled'
  if (inv.method === 'REPLY') return 'reply'
  if (inv.method === 'COUNTER') return 'proposal'
  if (inv.outdated) return 'outdated'
  const given = givenAnswer(inv)
  if (given) return ANSWER_KIND[given]
  if (inv.changes.length > 0) return 'update'
  return inv.rrule ? 'series' : 'invitation'
}

export const KIND_KEYS: Record<CardKind, StringKey> = {
  invitation: 'icKindInvitation',
  update: 'icKindUpdate',
  series: 'icKindSeries',
  accepted: 'icKindAccepted',
  maybe: 'icKindMaybe',
  declined: 'icKindDeclined',
  outdated: 'icKindOutdated',
  canceled: 'icKindCanceled',
  reply: 'icKindReply',
  proposal: 'icKindProposal'
}

/** "Jonas Weber", or the address when the invitation gives no name. */
export function organizerName(inv: InvitationView, t: Translate): string {
  return inv.organizer?.name?.trim() || inv.organizer?.email || t('icSomeone')
}

const WHAT_KEYS: Record<InvitationChangeField, [plain: StringKey, fresh: StringKey]> = {
  time: ['icWhatTime', 'icNewTime'],
  repeat: ['icWhatRepeat', 'icNewRepeat'],
  summary: ['icWhatTitle', 'icNewTitle'],
  location: ['icWhatPlace', 'icNewPlace'],
  description: ['icWhatNotes', 'icNewNotes'],
  conference: ['icWhatLink', 'icNewLinkWhat']
}

/** "the time, the place and the notes"; `fresh`: "the new time, …". */
export function changeWords(
  changes: readonly InvitationChangeField[],
  t: Translate,
  fresh = false
): string {
  const words = changes.map((c) => t(WHAT_KEYS[c][fresh ? 1 : 0]))
  if (words.length <= 1) return words.join('')
  return `${words.slice(0, -1).join(', ')} ${t('icAnd')} ${words[words.length - 1]}`
}

/** The line under the title: who invites, who changed what, who answered. */
export function headerLine(inv: InvitationView, t: Translate): string {
  const organizer = organizerName(inv, t)
  if (inv.method === 'CANCEL') return t('icCanceledBy', { organizer })
  if (inv.method === 'REPLY')
    return t('icReplyFrom', { name: inv.reply?.name ?? inv.reply?.email ?? organizer })
  if (inv.method === 'COUNTER') return t('icProposalFrom', { name: organizer })
  if (inv.changes.length > 0)
    return t('icUpdatedBy', { organizer, what: changeWords(inv.changes, t) })
  const organizerListed = inv.attendees.some(
    (a) => a.email.toLowerCase() === inv.organizer?.email.toLowerCase()
  )
  const others = Math.max(0, inv.attendeeCount - 1 - (organizerListed ? 1 : 0))
  if (others === 0) return t('icInvitesYou', { organizer })
  if (others === 1) return t('icInvitesYouOne', { organizer })
  return t('icInvitesYouMany', { organizer, n: others })
}

// ── Day strip ───────────────────────────────────────────────────────────────

export interface StripBlock {
  label: string
  /** Position and width in percent of the track */
  left: number
  width: number
  /** 'was': the time the event has now, beside a proposed time */
  kind: 'own' | 'clash' | 'this' | 'was'
  startUtc: number
  endUtc: number
}

export interface StripModel {
  blocks: StripBlock[]
  /** Full hours inside the strip: position in percent and the hour as text */
  hours: Array<{ left: number; label: string }>
  clashes: Array<{ summary: string; startUtc: number; endUtc: number }>
}

const HOUR = 60 * 60 * 1000

function clockTime(lang: CardLang, timeZone?: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone
  })
}

export function timeRange(
  startUtc: number,
  endUtc: number,
  lang: CardLang,
  timeZone?: string
): string {
  const f = clockTime(lang, timeZone)
  return endUtc > startUtc ? `${f.format(startUtc)}–${f.format(endUtc)}` : f.format(startUtc)
}

export function stripModel(
  inv: Pick<InvitationView, 'day' | 'startUtc' | 'endUtc' | 'summary'>,
  thisLabel: string,
  lang: CardLang,
  timeZone?: string,
  /** A proposal: the event's time as it stands, drawn as an outline */
  was?: { startUtc: number; endUtc: number } | null
): StripModel | null {
  const day = inv.day
  if (!day || inv.startUtc === null || day.endUtc <= day.startUtc) return null
  const span = day.endUtc - day.startUtc
  const place = (startUtc: number, endUtc: number): { left: number; width: number } => {
    const from = Math.max(startUtc, day.startUtc)
    const to = Math.min(Math.max(endUtc, startUtc + HOUR / 4), day.endUtc)
    return {
      left: ((from - day.startUtc) / span) * 100,
      width: (Math.max(0, to - from) / span) * 100
    }
  }
  const blocks: StripBlock[] = day.events.map((e) => ({
    label: e.summary,
    ...place(e.startUtc, e.endUtc),
    kind: e.clash ? 'clash' : 'own',
    startUtc: e.startUtc,
    endUtc: e.endUtc
  }))
  if (was && was.endUtc > day.startUtc && was.startUtc < day.endUtc)
    blocks.push({
      label: clockTime(lang, timeZone).format(was.startUtc),
      ...place(was.startUtc, was.endUtc),
      kind: 'was',
      startUtc: was.startUtc,
      endUtc: was.endUtc
    })
  const end = Math.max(inv.endUtc ?? inv.startUtc, inv.startUtc)
  blocks.push({
    label: inv.summary ?? thisLabel,
    ...place(inv.startUtc, end),
    kind: 'this',
    startUtc: inv.startUtc,
    endUtc: end
  })
  const hourOf = new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone
  })
  const hours: StripModel['hours'] = []
  // The strip starts on the event's start minus two hours; ticks sit on that grid
  for (let at = day.startUtc; at <= day.endUtc; at += HOUR) {
    hours.push({ left: ((at - day.startUtc) / span) * 100, label: hourOf.format(at) })
  }
  return {
    blocks,
    hours,
    clashes: day.events.filter((e) => e.clash)
  }
}

/** The strip in words, for screen readers. */
export function stripLabel(
  model: StripModel,
  heading: string,
  t: Translate,
  lang: CardLang,
  timeZone?: string
): string {
  const parts = [...model.blocks]
    .sort((a, b) => a.startUtc - b.startUtc)
    .map((b) => {
      const time = timeRange(b.startUtc, b.endUtc, lang, timeZone)
      if (b.kind === 'this') return `${t('icDayThis')} ${time}`
      if (b.kind === 'was') return `${t('otTimeNow')} ${time}`
      return b.kind === 'clash' ? `${b.label} ${time} ${t('icDayClashWord')}` : `${b.label} ${time}`
    })
  return `${heading}: ${parts.join(', ')}`
}

export function dayHeading(
  startUtc: number,
  t: Translate,
  lang: CardLang,
  timeZone?: string
): string {
  const day = new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone
  }).format(startUtc)
  return t('icDayHeading', { day })
}

/** What the More menu sets for the next answer. */
export interface AnswerOptions {
  silent: boolean
  commentOpen: boolean
  comment: string
  calendarId: number | null
  /** Answer this one meeting of the series only (its RECURRENCE-ID) */
  occurrence: string | null
  /** "Answer as": another of the user's addresses than the one the card shows */
  answerAs: string | null
}

export const NO_OPTIONS: AnswerOptions = {
  silent: false,
  commentOpen: false,
  comment: '',
  calendarId: null,
  occurrence: null,
  answerAs: null
}

/** The day of one meeting of a series, from its RECURRENCE-ID ("Tue 13 Oct"). */
export function meetingDay(recurrenceId: string, lang: string): string {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(recurrenceId)
  const at = Date.parse(day ? `${recurrenceId}T00:00:00` : recurrenceId)
  if (!Number.isFinite(at)) return recurrenceId
  return new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  }).format(at)
}

/**
 * The note about the answering address: shown when the user is not among the
 * guests (a list, an alias) or chose another address under More.
 */
export function answerAsText(
  inv: Pick<InvitationView, 'answerAs' | 'serverHandlesReply'>,
  options: Pick<AnswerOptions, 'answerAs'>,
  t: Translate
): string | null {
  const as = inv.answerAs
  if (!as || inv.serverHandlesReply) return null
  const address = options.answerAs ?? as.address
  if (!address) return null
  const chosen = options.answerAs !== null && options.answerAs !== as.address
  if (as.invited && !chosen) return null
  const lead = chosen
    ? t('icAsChosen', { address })
    : as.through
      ? t('icAsThrough', { through: as.through, address })
      : t('icAsNotGuest', { address })
  return as.choices.length > 1 ? `${lead} ${t('icAsChange')}` : lead
}
