import { describe, expect, it } from 'vitest'
import { aiStatusView } from '@renderer/components/frame/ai-status'

const ollama = { name: 'Ollama', local: true, ok: true }
const openrouter = { name: 'OpenRouter', local: false, ok: true }

describe('aiStatusView (top bar dot)', () => {
  it('is grey while the first check runs', () => {
    expect(aiStatusView(undefined, true)).toMatchObject({
      tone: 'off',
      status: { key: 'aiStatusChecking' }
    })
  })

  it('is green with "Local only" when local models answer and Local only is on', () => {
    const view = aiStatusView({ state: 'ok', remote: false, providers: [ollama] }, true)
    expect(view).toEqual({
      tone: 'local',
      label: { key: 'localOnlyBadge' },
      status: { key: 'aiStatusReady' }
    })
  })

  it('is purple and names the cloud service when one is in use', () => {
    const view = aiStatusView({ state: 'ok', remote: true, providers: [ollama, openrouter] }, false)
    expect(view.tone).toBe('cloud')
    expect(view.label).toEqual({ key: 'aiStatusCloud', names: 'OpenRouter' })
  })

  it('is red and names what does not answer, also for a cloud model', () => {
    const view = aiStatusView(
      { state: 'unreachable', remote: true, providers: [ollama, { ...openrouter, ok: false }] },
      false
    )
    expect(view.tone).toBe('down')
    expect(view.status).toEqual({ key: 'aiStatusUnreachable', names: 'OpenRouter' })
  })

  it('is grey and points to Settings when no model is set up', () => {
    expect(aiStatusView({ state: 'off', remote: false, providers: [] }, false)).toMatchObject({
      tone: 'off',
      label: { key: 'aiStatusOff' }
    })
  })
})
