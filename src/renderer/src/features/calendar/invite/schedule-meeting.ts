import type { CalendarAttendee } from '@shared/calendar-types'
import { invoke } from '@renderer/lib/ipc'
import { useCalendar } from '@renderer/stores/calendar'
import { usePaper } from '@renderer/stores/paper'
import { addAttendee } from '../attendees'
import { dayKey, nextFullHour } from '../dates'
import { defaultSlot, formFromSlot } from '../event-form'

// "Schedule a meeting" from a mail thread: opens the new-event editor with the thread's
// title and people at the next full hour. Nothing is saved or sent until the user saves.

export async function scheduleMeetingFromThread(threadKey: string): Promise<void> {
  const draft = await invoke('calendar:meetingFromThread', { threadKey })
  if (!draft) return
  const slot = defaultSlot(nextFullHour(new Date()).getTime())
  const form = {
    ...formFromSlot(slot.startMs, slot.endMs, false, draft.calendarId),
    summary: draft.summary
  }
  const fromThread = draft.attendees.reduce<CalendarAttendee[]>(
    (list, a) => addAttendee(list, a.email, a.name),
    []
  )
  usePaper.getState().setView('calendar')
  const calendar = useCalendar.getState()
  calendar.setAnchor(dayKey(new Date(slot.startMs)))
  calendar.openNew(form, { fromThread })
}
