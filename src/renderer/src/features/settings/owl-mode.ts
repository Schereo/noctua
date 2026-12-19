import type { InvokeOutput } from '@shared/ipc-contract'
import { pickLocalModels } from '@shared/local-models'
import { invoke } from '@renderer/lib/ipc'
import { useSwitchSetting } from './ui/useSetting'

/** Where the owl thinks: switched off, on a model server on this Mac, or a cloud service. */
export type OwlMode = 'off' | 'local' | 'cloud'

type Profile = InvokeOutput<'ai:profiles:list'>['profiles'][number]
type Assignments = InvokeOutput<'ai:tasks:get'>

/** The owl's on/off switch (ai.enabled, on unless set to '0'). */
export function useOwlOn(): boolean {
  return useSwitchSetting('ai.enabled', true)[0]
}

/** Drafting decides the mode: it is the task that reads and writes the most. */
export function owlModeOf(
  enabled: boolean,
  assignments: Assignments | undefined,
  profiles: readonly Profile[] | undefined
): OwlMode {
  if (!enabled) return 'off'
  const draft = profiles?.find((p) => p.id === assignments?.draft.profileId)
  return draft?.isLocal ? 'local' : 'cloud'
}

const SERVER_NAMES: Record<string, string> = {
  ollama: 'Ollama',
  lmstudio: 'LM Studio',
  llamacpp: 'llama.cpp',
  localai: 'LocalAI'
}

export type LocalSetup =
  { ok: true; name: string } | { ok: false; reason: 'no-server' | 'no-model' }

/**
 * Points sorting and drafting at a model server on this Mac: the first local
 * provider that exists, otherwise one found on the usual ports. Models are
 * picked like onboarding does (a small one sorts, the largest writes).
 */
export async function switchToLocalModels(profiles: readonly Profile[]): Promise<LocalSetup> {
  let server = profiles.find((p) => p.isLocal)
  if (!server) {
    const { found } = await invoke('ai:detectLocal', undefined)
    const first = found[0]
    if (!first) return { ok: false, reason: 'no-server' }
    const { profile } = await invoke('ai:profiles:create', {
      name: SERVER_NAMES[first.kind] ?? first.kind,
      baseUrl: first.baseUrl,
      apiStyle: 'chat',
      isLocal: true
    })
    server = profile
  }
  const list = await invoke('ai:profileModels', {
    profileId: server.id,
    manual: true,
    kind: 'chat'
  })
  const picked = pickLocalModels(list.models.map((m) => m.id))
  if (!picked.draft) return { ok: false, reason: 'no-model' }
  await invoke('ai:tasks:set', {
    task: 'triage',
    profileId: server.id,
    model: picked.triage || picked.draft
  })
  await invoke('ai:tasks:set', { task: 'draft', profileId: server.id, model: picked.draft })
  return { ok: true, name: server.name }
}

/** Sorting and drafting through OpenRouter with its default models. */
export async function switchToCloudModels(): Promise<void> {
  await invoke('ai:tasks:set', { task: 'triage', profileId: 'openrouter', model: '' })
  await invoke('ai:tasks:set', { task: 'draft', profileId: 'openrouter', model: '' })
}
