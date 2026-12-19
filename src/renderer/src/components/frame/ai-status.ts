import type { AiHealth } from '@shared/ipc/ai'
import type { StringKey } from '@renderer/i18n/strings'

/** green: local and working · purple: a cloud model, working · red: not reachable · grey: off or unknown */
export type AiStatusTone = 'local' | 'cloud' | 'down' | 'off'

export interface AiStatusView {
  tone: AiStatusTone
  label: { key: StringKey; names?: string }
  status: { key: StringKey; names?: string }
}

const names = (list: AiHealth['providers']): string => list.map((p) => p.name).join(', ')

/** What the top bar dot shows for the owl's models. */
export function aiStatusView(health: AiHealth | undefined, localOnly: boolean): AiStatusView {
  const local: AiStatusView['label'] = { key: localOnly ? 'localOnlyBadge' : 'aiStatusLocal' }
  if (!health) return { tone: 'off', label: local, status: { key: 'aiStatusChecking' } }
  if (health.state === 'off') {
    return { tone: 'off', label: { key: 'aiStatusOff' }, status: { key: 'aiStatusOffHint' } }
  }
  const cloud = health.providers.filter((p) => !p.local)
  const label: AiStatusView['label'] = health.remote
    ? { key: 'aiStatusCloud', names: names(cloud) }
    : local
  if (health.state === 'unreachable') {
    const down = health.providers.filter((p) => !p.ok)
    return { tone: 'down', label, status: { key: 'aiStatusUnreachable', names: names(down) } }
  }
  return { tone: health.remote ? 'cloud' : 'local', label, status: { key: 'aiStatusReady' } }
}
