import { describe, expect, it } from 'vitest'
import { checkAiHealth } from '../../src/main/ai/health'

/** The top bar dot: off without models, red when one doesn't answer, remote when a cloud model is in use. */
const local = { id: 'ollama', name: 'Ollama', local: true, key: 'ollama|http://127.0.0.1:11434/v1' }
const cloud = {
  id: 'openrouter',
  name: 'OpenRouter',
  local: false,
  key: 'openrouter|https://x.example'
}

describe('checkAiHealth', () => {
  it('is off when no task has a model', async () => {
    const health = await checkAiHealth({ usedProviders: () => [], probe: async () => true })
    expect(health).toEqual({ state: 'off', remote: false, providers: [] })
  })

  it('is ok and local when every local model answers', async () => {
    const health = await checkAiHealth({ usedProviders: () => [local], probe: async () => true })
    expect(health.state).toBe('ok')
    expect(health.remote).toBe(false)
  })

  it('says remote when a cloud model is in use', async () => {
    const health = await checkAiHealth({
      usedProviders: () => [local, cloud],
      probe: async () => true
    })
    expect(health).toMatchObject({ state: 'ok', remote: true })
  })

  it('is unreachable when any model does not answer, and names it', async () => {
    const health = await checkAiHealth({
      usedProviders: () => [local, cloud],
      probe: async (p) => p.id !== 'ollama'
    })
    expect(health.state).toBe('unreachable')
    expect(health.providers.filter((p) => !p.ok).map((p) => p.name)).toEqual(['Ollama'])
  })
})
