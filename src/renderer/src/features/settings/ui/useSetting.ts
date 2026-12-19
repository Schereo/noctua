import { useQuery, useQueryClient } from '@tanstack/react-query'
import { invoke } from '@renderer/lib/ipc'

export const settingQueryKey = (key: string): readonly string[] => ['setting', key]

/**
 * One allowlisted setting as [value, set]. Reads once through settings:get and
 * writes through settings:set; the new value shows at once and the query is
 * refreshed from main afterwards. `fallback` is the value an unset key means.
 */
export function useSetting(
  key: string,
  fallback: string
): [value: string, set: (value: string) => Promise<void>] {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: settingQueryKey(key),
    queryFn: async () => (await invoke('settings:get', { key })).value ?? null
  })
  const set = async (value: string): Promise<void> => {
    queryClient.setQueryData(settingQueryKey(key), value)
    try {
      await invoke('settings:set', { key, value })
    } finally {
      void queryClient.invalidateQueries({ queryKey: settingQueryKey(key) })
    }
  }
  return [query.data ?? fallback, set]
}

/** An on/off setting stored as '1'/'0'. `on` is what an unset key means. */
export function useSwitchSetting(
  key: string,
  on: boolean
): [value: boolean, set: (next: boolean) => Promise<void>] {
  const [value, set] = useSetting(key, on ? '1' : '0')
  return [value === '1', (next) => set(next ? '1' : '0')]
}

/** Settings show expert rows (ui.expertSettings). */
export function useExpertSettings(): [on: boolean, set: (next: boolean) => Promise<void>] {
  return useSwitchSetting('ui.expertSettings', false)
}
