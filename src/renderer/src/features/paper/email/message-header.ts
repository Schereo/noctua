import type { MessageDetail } from '@shared/types'

type Recipient = MessageDetail['to'][number]

/** At most this many names per line; the rest is "+n". */
const SHOWN_RECIPIENTS = 3

/** Hues that stay clear and calm at avatar lightness (no olive or mustard). */
const AVATAR_HUES = [212, 236, 262, 290, 322, 350, 8, 24, 160, 184, 140, 200]

/** Stable hue per sender, so the same person keeps the same colour. */
export function avatarHue(key: string): number {
  let hash = 0
  for (const ch of key.toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return AVATAR_HUES[hash % AVATAR_HUES.length]
}

/** First letter of the name (or address), skipping quotes and symbols. */
export function avatarInitial(name: string): string {
  const letter = name.match(/\p{L}|\p{N}/u)?.[0]
  return (letter ?? '?').toUpperCase()
}

export function recipientLine(list: Recipient[]): string {
  const names = list.map((r) => r.name?.trim() || r.address)
  const shown = names.slice(0, SHOWN_RECIPIENTS).join(', ')
  const more = names.length - SHOWN_RECIPIENTS
  return more > 0 ? `${shown} +${more}` : shown
}
