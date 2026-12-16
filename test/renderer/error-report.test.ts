import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reportRendererError, resetErrorReportLimit } from '@renderer/lib/error-report'

describe('reportRendererError', () => {
  const invoke = vi.fn(() => Promise.resolve({ ok: true }))
  beforeEach(() => {
    invoke.mockClear()
    resetErrorReportLimit()
    vi.stubGlobal('window', { noctua: { invoke } })
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('sends boundary errors with their component stack to the log', () => {
    reportRendererError(new RangeError('Invalid time value'), '\n    at EditorForm')
    expect(invoke).toHaveBeenCalledWith('errors:report', {
      kind: 'boundary',
      name: 'RangeError',
      message: 'Invalid time value',
      stack: expect.stringContaining('RangeError'),
      componentStack: '\n    at EditorForm'
    })
  })

  it('reports one error object once, even from two places', () => {
    const err = new Error('twice')
    reportRendererError(err, 'at A')
    reportRendererError(err, undefined, 'error')
    expect(invoke).toHaveBeenCalledTimes(1)
  })

  it('limits a flood of errors', () => {
    for (let i = 0; i < 100; i++) reportRendererError(new Error(`loop ${i}`), undefined, 'error')
    expect(invoke).toHaveBeenCalledTimes(30)
  })

  it('never throws, also for non-errors and a failing bridge', () => {
    invoke.mockImplementationOnce(() => Promise.reject(new Error('gone')))
    expect(() => reportRendererError('just a string', undefined, 'rejection')).not.toThrow()
    expect(invoke).toHaveBeenCalledWith(
      'errors:report',
      expect.objectContaining({ kind: 'rejection', name: 'Error', message: 'just a string' })
    )
  })
})
