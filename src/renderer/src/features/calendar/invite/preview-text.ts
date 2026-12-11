import type { DetailField, SaveAction, SendPreview } from '@shared/send-preview'
import type { StringKey } from '@renderer/i18n/strings'

// The words of the send preview line and of the prompts. Pure: the editor
// passes its translate function, so the sentences are tested without React.

export type Translate = (key: StringKey, vars?: Record<string, string | number>) => string
export type PreviewIcon = 'mail' | 'server' | 'info'

/** One or two guests by name ("Ana Ruiz and Bob"), counts from three on ("4 guests"). */
export function guestWords(
  emails: readonly string[],
  names: ReadonlyMap<string, string>,
  t: Translate
): string {
  const name = (email: string): string => names.get(email) || email
  if (emails.length === 1) return name(emails[0])
  if (emails.length === 2) return t('ivAnd', { a: name(emails[0]), b: name(emails[1]) })
  return t('ivGuestsN', { n: emails.length })
}

const FIELD_KEYS: Record<DetailField, StringKey> = {
  title: 'ivFieldTitle',
  notes: 'ivFieldNotes',
  place: 'ivFieldPlace',
  link: 'ivFieldLink'
}
const FIELD_THE_KEYS: Record<DetailField, StringKey> = {
  title: 'ivFieldTitleThe',
  notes: 'ivFieldNotesThe',
  place: 'ivFieldPlaceThe',
  link: 'ivFieldLinkThe'
}

/** "new title, new place"; at most three, then "and more". */
export function fieldWords(fields: readonly DetailField[], t: Translate, the = false): string {
  const keys = the ? FIELD_THE_KEYS : FIELD_KEYS
  const words = fields.slice(0, 3).map((f) => t(keys[f]))
  const list =
    the && words.length > 1
      ? t('ivAnd', { a: words.slice(0, -1).join(', '), b: words[words.length - 1] })
      : words.join(', ')
  return fields.length > 3 ? t('ivFieldsMore', { list: words.join(', ') }) : list
}

function guestChanges(
  added: readonly string[],
  removed: readonly string[],
  names: ReadonlyMap<string, string>,
  t: Translate
): string | null {
  if (added.length > 0 && removed.length > 0)
    return t('ivPrevAddedRemoved', {
      added: guestWords(added, names, t),
      removed: guestWords(removed, names, t)
    })
  if (added.length > 0) return t('ivPrevAdded', { who: guestWords(added, names, t) })
  if (removed.length > 0) return t('ivPrevRemoved', { who: guestWords(removed, names, t) })
  return null
}

export interface PreviewLine {
  icon: PreviewIcon
  text: string
}

/** The line above the buttons; null when there is nothing to say. */
export function previewLine(
  preview: SendPreview,
  ctx: {
    names: ReadonlyMap<string, string>
    /** Address invitations are sent from */
    from: string | null
    serverHost: string
    existing: boolean
  },
  t: Translate
): PreviewLine | null {
  const who = (emails: readonly string[]): string => guestWords(emails, ctx.names, t)
  const join = (...parts: Array<string | null>): string => parts.filter(Boolean).join(' ')
  switch (preview.kind) {
    case 'none':
      return null
    case 'invite':
      return {
        icon: 'mail',
        text: t('ivPrevInvite', { who: who(preview.to), addr: ctx.from ?? '?' })
      }
    case 'reschedule':
      return {
        icon: 'mail',
        text: join(
          t('ivPrevReschedule', { who: who(preview.to) }),
          guestChanges(preview.added, preview.removed, ctx.names, t)
        )
      }
    case 'details':
      return {
        icon: 'mail',
        text: join(
          t('ivPrevDetails', { who: who(preview.to), fields: fieldWords(preview.fields, t) }),
          guestChanges(preview.added, preview.removed, ctx.names, t)
        )
      }
    case 'ask':
      return { icon: 'info', text: t('ivPrevAsk', { who: who(preview.to) }) }
    case 'guests-only':
      return {
        icon: 'mail',
        text: join(
          guestChanges(preview.added, preview.removed, ctx.names, t),
          preview.others === 1
            ? t('ivPrevOther1')
            : preview.others > 1
              ? t('ivPrevOthers', { n: preview.others })
              : null
        )
      }
    case 'server':
      return {
        icon: 'server',
        text: t('ivPrevServer', { host: ctx.serverHost, who: who(preview.to) })
      }
    case 'silent':
      return { icon: 'info', text: t(ctx.existing ? 'ivPrevSilent' : 'ivPrevSilentNew') }
    case 'unchanged':
      return preview.privateChanged ? { icon: 'info', text: t('ivPrevPrivate') } : null
  }
}

const ACTION_KEYS: Record<SaveAction, StringKey> = {
  save: 'cvSave',
  send: 'ivSaveSend',
  'send-update': 'ivSaveSendUpdate',
  silent: 'ivSaveSilent'
}

export const saveLabelKey = (action: SaveAction): StringKey => ACTION_KEYS[action]

/** Does this save put a mail in front of guests? (Message field and encryption notice.) */
export function willSend(preview: SendPreview): boolean {
  return (
    preview.kind === 'invite' ||
    preview.kind === 'reschedule' ||
    preview.kind === 'details' ||
    preview.kind === 'guests-only' ||
    preview.kind === 'ask'
  )
}
