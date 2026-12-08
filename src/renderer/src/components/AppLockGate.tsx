import { useEffect, useState } from 'react'
import { invoke, onPush } from '@renderer/lib/ipc'
import { initLanguage, useT } from '@renderer/lib/i18n'

/**
 * Renders the app only while it is unlocked. Locked, the app is unmounted
 * (nothing of the mail stays on screen or in the React tree) and only the
 * lock screen remains; the main process refuses all other IPC meanwhile.
 */
export function AppLockGate({ children }: { children: React.ReactNode }): React.JSX.Element | null {
  const [locked, setLocked] = useState<boolean | null>(null)
  useEffect(() => {
    const off = onPush('appLock:changed', ({ locked: next }) => setLocked(next))
    void invoke('appLock:status', undefined)
      .then((s) => setLocked(s.locked))
      // Older main process without the lock: behave as unlocked
      .catch(() => setLocked(false))
    return off
  }, [])
  if (locked === null) return null
  return locked ? <LockScreen /> : <>{children}</>
}

function LockScreen(): React.JSX.Element {
  const t = useT()
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void invoke('settings:getMany', { keys: ['ui.language', 'ui.theme'] }).then(({ values }) => {
      initLanguage(values['ui.language'])
      if (values['ui.theme'] === 'dark') setTheme('dark')
    })
  }, [])

  const unlock = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const result = await invoke('appLock:unlock', undefined)
      if (!result.ok) {
        setError(t(result.error === 'unavailable' ? 'appLockNoTouchId' : 'appLockFailed'))
      }
    } finally {
      setBusy(false)
    }
  }

  // Ask right away when the lock screen appears (a timer, so StrictMode's
  // double mount asks once)
  useEffect(() => {
    const timer = setTimeout(() => void unlock(), 0)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on mount
  }, [])

  return (
    <div className="app-lock" data-theme={theme}>
      <div className="app-lock__card">
        <div className="app-lock__title">{t('appLockTitle')}</div>
        <div className="app-lock__note">{t('appLockScreenNote')}</div>
        <button
          type="button"
          className="app-lock__button"
          onClick={() => void unlock()}
          disabled={busy}
          autoFocus
        >
          {t('appLockUnlock')}
        </button>
        {error && (
          <div className="app-lock__error" role="alert">
            {error}
          </div>
        )}
      </div>
    </div>
  )
}
