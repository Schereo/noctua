import { useEffect } from 'react'
import { usePaper } from '@renderer/stores/paper'
import { applyAppearance, onSystemSchemeChange } from './apply'

/**
 * Keeps the document root on the chosen theme and mode. With mode "system",
 * it follows macOS switching between light and dark while the app is open.
 */
export function useAppearance(): void {
  const theme = usePaper((s) => s.colorTheme)
  const mode = usePaper((s) => s.colorMode)
  useEffect(() => {
    applyAppearance({ theme, mode })
    if (mode !== 'system') return
    return onSystemSchemeChange(() => applyAppearance({ theme, mode }))
  }, [theme, mode])
}
