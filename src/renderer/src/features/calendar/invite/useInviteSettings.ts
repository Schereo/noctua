import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { httpsAddress, parseMeetingRooms, type MeetingRoom } from '@shared/conference'
import { invoke } from '@renderer/lib/ipc'

// Settings of the invitation screens: what happens to title, notes, place or
// link edits (calendar.guestUpdates), the Jitsi server and the personal rooms.

export interface InviteSettings {
  guestUpdates: 'ask' | 'auto'
  /** https address, null when none is set */
  jitsiServer: string | null
  rooms: MeetingRoom[]
}

export const DEFAULT_INVITE_SETTINGS: InviteSettings = {
  guestUpdates: 'ask',
  jitsiServer: null,
  rooms: []
}

const KEY = ['settings', 'invitations'] as const

async function load(): Promise<InviteSettings> {
  const [updates, jitsi, rooms] = await Promise.all([
    invoke('settings:get', { key: 'calendar.guestUpdates' }),
    invoke('settings:get', { key: 'meetings.jitsiServer' }),
    invoke('settings:get', { key: 'meetings.rooms' })
  ])
  return {
    guestUpdates: updates.value === 'auto' ? 'auto' : 'ask',
    jitsiServer: httpsAddress(jitsi.value),
    rooms: parseMeetingRooms(rooms.value) ?? []
  }
}

export function useInviteSettings(): UseQueryResult<InviteSettings> {
  return useQuery({ queryKey: KEY, queryFn: load, staleTime: 30_000 })
}

/** Writes one of the settings and reloads them everywhere they are shown. */
export function useSaveInviteSetting(): (
  key: 'calendar.guestUpdates' | 'meetings.jitsiServer' | 'meetings.rooms',
  value: string
) => Promise<void> {
  const queryClient = useQueryClient()
  return async (key, value) => {
    await invoke('settings:set', { key, value })
    await queryClient.invalidateQueries({ queryKey: KEY })
  }
}
