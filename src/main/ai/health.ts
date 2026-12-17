import type { AiHealth } from '@shared/ipc/ai'
import { appleFmStatus } from './apple-fm'
import { testProfileConnection } from './model-test'
import { getProfile, getTaskProfileId, taskBlockReason } from './providers/registry'
import type { AiTask } from './providers/types'

const TASKS: AiTask[] = ['triage', 'draft', 'decision', 'stt']
/** A probe that takes longer than this counts as not reachable. */
const PROBE_TIMEOUT_MS = 6_000
/**
 * The top bar asks every minute. Local servers are probed about that often;
 * cloud services less, so the status adds little traffic to them.
 */
const CACHE_LOCAL_MS = 45_000
const CACHE_REMOTE_MS = 5 * 60_000

interface UsedProvider {
  id: string
  name: string
  local: boolean
  /** Changes when the provider's address changes, so the old probe isn't reused */
  key: string
}

export interface HealthDeps {
  /** Providers the tasks would use right now (blocked tasks left out). */
  usedProviders: () => UsedProvider[]
  probe: (provider: UsedProvider) => Promise<boolean>
}

const APPLE: UsedProvider = { id: 'apple', name: 'Apple Intelligence', local: true, key: 'apple' }

function usedProviders(): UsedProvider[] {
  const used = new Map<string, UsedProvider>()
  for (const task of TASKS) {
    const id = getTaskProfileId(task)
    if (!id) continue
    if (id === 'apple') {
      used.set(id, APPLE)
      continue
    }
    // Local only, no key or no model: the task doesn't run, so it can't fail
    if (taskBlockReason(task) !== null) continue
    const profile = getProfile(id)
    if (profile) {
      used.set(id, {
        id,
        name: profile.name,
        local: profile.isLocal,
        key: `${id}|${profile.baseUrl}`
      })
    }
  }
  return [...used.values()]
}

async function probe(provider: UsedProvider): Promise<boolean> {
  if (provider.id === 'apple') {
    const status = await appleFmStatus()
    return status.state === 'available'
  }
  const timeout = new Promise<boolean>((resolve) =>
    setTimeout(() => resolve(false), PROBE_TIMEOUT_MS).unref()
  )
  const reached = testProfileConnection(provider.id).then((r) => r.ok)
  return Promise.race([reached, timeout])
}

/** Whether the owl's models answer, and whether any of them is a cloud service. */
export async function checkAiHealth(deps: HealthDeps): Promise<AiHealth> {
  const providers = deps.usedProviders()
  const results = await Promise.all(
    providers.map(async (p) => ({ name: p.name, local: p.local, ok: await deps.probe(p) }))
  )
  const state = results.length === 0 ? 'off' : results.every((r) => r.ok) ? 'ok' : 'unreachable'
  return { state, remote: results.some((r) => !r.local), providers: results }
}

const probes = new Map<string, { at: number; ok: boolean }>()

async function cachedProbe(provider: UsedProvider, force: boolean): Promise<boolean> {
  const hit = probes.get(provider.key)
  const maxAge = provider.local ? CACHE_LOCAL_MS : CACHE_REMOTE_MS
  if (!force && hit && Date.now() - hit.at < maxAge) return hit.ok
  const ok = await probe(provider)
  probes.set(provider.key, { at: Date.now(), ok })
  return ok
}

/**
 * Health for the top bar. The providers in use are read fresh on every call,
 * so a settings change shows at once; only the network probes are cached.
 */
export function aiHealth(force = false): Promise<AiHealth> {
  return checkAiHealth({ usedProviders, probe: (p) => cachedProbe(p, force) })
}
