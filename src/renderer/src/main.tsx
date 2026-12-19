// Local fonts (CSP-safe, bundled): Newsreader for Letterpress reading text, Plex Mono for its key hints
import '@fontsource/newsreader/400.css'
import '@fontsource/newsreader/500.css'
import '@fontsource/newsreader/600.css'
import '@fontsource/newsreader/400-italic.css'
import '@fontsource/newsreader/500-italic.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import '@fontsource/ibm-plex-mono/600.css'
import './styles/paper.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { AppLockGate } from './components/AppLockGate'
import { ErrorBoundary, ErrorPanel } from './components/ErrorBoundary'
import { startLongTaskObserver } from './lib/diagnostics'
import { installGlobalErrorHandlers } from './lib/error-report'
import { foregroundPerf, registerQueryCacheProbe } from './lib/foreground-perf'
import { configureBudgetReporting } from './lib/perf-budget'
import { applyAppearance, cachedAppearance } from './theme/apply'

// The last theme before the first paint; the stored settings follow a moment later
applyAppearance(cachedAppearance())

installGlobalErrorHandlers()
startLongTaskObserver()
configureBudgetReporting()
foregroundPerf.markBoot()

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => console.error('[query]', query.queryKey, error)
  }),
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false
    }
  }
})

registerQueryCacheProbe((queryKey) => {
  const state = queryClient.getQueryState(queryKey)
  return state?.status === 'success' && state.data !== undefined
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary
      fallback={({ error, reset }) => <ErrorPanel error={error} onRetry={reset} whole />}
    >
      <QueryClientProvider client={queryClient}>
        <AppLockGate>
          <App />
        </AppLockGate>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>
)
