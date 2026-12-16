// One place every renderer error goes to: error boundaries (a part of the
// window stopped rendering) and the window's own error and unhandled-rejection
// events. For now it only logs; collecting reports builds on this function.

/** Reports an error the renderer caught; never throws. */
export function reportRendererError(error: unknown, componentStack?: string | null): void {
  try {
    console.error('[renderer:crash]', error, componentStack ?? '')
  } catch {
    // Reporting must never be the next crash
  }
}

let installed = false

/** Window-wide handlers for errors outside React rendering (event handlers, promises). */
export function installGlobalErrorHandlers(target: Window = window): void {
  if (installed) return
  installed = true
  target.addEventListener('error', (e) => reportRendererError(e.error ?? e.message))
  target.addEventListener('unhandledrejection', (e) => reportRendererError(e.reason))
}
