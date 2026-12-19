import { create } from 'zustand'

/**
 * Notes typed into the owl bar of a composer. Only the owl reads them: they
 * never go into the email, the local draft text or Sent. Kept for this
 * session per composer slot, so a note survives switching threads, and
 * cleared when the email is sent or discarded. Not stored on disk.
 *
 * Slots: `reply:<threadKey>`, `new`, `nudge:<messageId>`.
 */
interface OwlNoteStore {
  notes: Record<string, string>
  /** The note as it was when the owl last wrote for this slot. */
  asked: Record<string, string>
  /** ⌘J from outside a composer: the next owl bar that mounts takes focus. */
  pendingFocus: boolean
  setNote: (slot: string, note: string) => void
  markAsked: (slot: string, note: string) => void
  clear: (slot: string) => void
  requestFocus: () => void
  clearFocusRequest: () => void
}

function without(record: Record<string, string>, key: string): Record<string, string> {
  if (!(key in record)) return record
  const next = { ...record }
  delete next[key]
  return next
}

export const useOwlNote = create<OwlNoteStore>((set) => ({
  notes: {},
  asked: {},
  pendingFocus: false,
  setNote: (slot, note) => set((s) => ({ notes: { ...s.notes, [slot]: note } })),
  markAsked: (slot, note) => set((s) => ({ asked: { ...s.asked, [slot]: note.trim() } })),
  clear: (slot) => set((s) => ({ notes: without(s.notes, slot), asked: without(s.asked, slot) })),
  requestFocus: () => set({ pendingFocus: true }),
  clearFocusRequest: () => set({ pendingFocus: false })
}))

export const replyNoteSlot = (threadKey: string): string => `reply:${threadKey}`
export const NEW_NOTE_SLOT = 'new'
export const nudgeNoteSlot = (messageId: number): string => `nudge:${messageId}`

/** A note the owl has not acted on yet (sending would leave it unused). */
export function isNoteUnused(note: string, asked: string | undefined): boolean {
  const trimmed = note.trim()
  return trimmed.length > 0 && trimmed !== (asked ?? '')
}

/** Read-only hook for one slot's note state. */
export function useSlotNote(slot: string | null): { note: string; unused: boolean } {
  const note = useOwlNote((s) => (slot ? (s.notes[slot] ?? '') : ''))
  const asked = useOwlNote((s) => (slot ? s.asked[slot] : undefined))
  return { note, unused: isNoteUnused(note, asked) }
}
