import { app } from 'electron'
import { errorLog } from './error-log'

// Main-process sources for the error log: uncaught exceptions, unhandled
// promise rejections, and renderer or helper processes that died. Installed
// once at startup, before anything else can fail.

let installed = false

export function installMainErrorCapture(): void {
  if (installed) return
  installed = true

  // The monitor variant observes without changing what Node/Electron do next
  process.on('uncaughtExceptionMonitor', (error, origin) => {
    errorLog.recordError('main', origin, error)
    errorLog.persist()
  })

  // A listener replaces Node's default warning, so log it the same way
  process.on('unhandledRejection', (reason) => {
    console.error('[main] Unhandled promise rejection:', reason)
    errorLog.recordError('main', 'unhandledRejection', reason)
  })

  app.on('render-process-gone', (_event, _contents, details) => {
    if (details.reason === 'clean-exit') return
    errorLog.record({
      source: 'process',
      where: 'renderer',
      name: 'ProcessGone',
      message: `Renderer process gone: ${details.reason} (exit code ${details.exitCode})`
    })
    errorLog.persist()
  })

  app.on('child-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') return
    errorLog.record({
      source: 'process',
      where: details.type,
      name: 'ProcessGone',
      message: `${details.type} process gone: ${details.reason} (exit code ${details.exitCode})`
    })
  })

  app.on('before-quit', () => errorLog.persist())
}
