import { Component, useState, type ErrorInfo, type ReactNode } from 'react'
import { reportRendererError } from '@renderer/lib/error-report'
import { ReportProblemDialog } from './ReportProblemDialog'
import { Icon } from './frame/Icon'
import { useT } from '@renderer/lib/i18n'

// Error boundaries: when a part of the window throws while rendering, React
// unmounts everything up to the nearest boundary. Without one that is the
// whole window (a blank screen). Each boundary keeps the rest of the app
// working and shows a short message with a way back instead.

interface Props {
  children: ReactNode
  /** What the user sees instead of the broken part */
  fallback: (props: { error: Error; reset: () => void }) => ReactNode
  /** The part is shown again when one of these changes (e.g. another view) */
  resetKeys?: readonly unknown[]
  /** Runs on "Try again", before the part renders again */
  onReset?: () => void
}

interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    reportRendererError(error, info.componentStack ?? null)
  }

  componentDidUpdate(prev: Props): void {
    if (this.state.error && changed(prev.resetKeys, this.props.resetKeys)) {
      this.setState({ error: null })
    }
  }

  reset = (): void => {
    this.props.onReset?.()
    this.setState({ error: null })
  }

  render(): ReactNode {
    if (this.state.error) return this.props.fallback({ error: this.state.error, reset: this.reset })
    return this.props.children
  }
}

function changed(a: readonly unknown[] = [], b: readonly unknown[] = []): boolean {
  return a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]))
}

/**
 * The message in place of a broken part: what happened, that nothing was
 * lost, and the way back. `retryLabel` names what "Try again" does there.
 */
export function ErrorPanel({
  error,
  onRetry,
  retryLabel,
  whole = false
}: {
  error: Error
  onRetry: () => void
  retryLabel?: string
  /** The whole window failed: no "rest of Noctua" to keep using */
  whole?: boolean
}): React.JSX.Element {
  const t = useT()
  const [reporting, setReporting] = useState(false)
  return (
    <div role="alert" className="error-panel">
      <div className="error-panel__head">
        <Icon name="alert" size={20} strokeWidth={1.9} className="error-panel__icon" />
        <h2>{t('errPanelHead')}</h2>
      </div>
      <p className="error-panel__text">{t(whole ? 'errPanelTextWhole' : 'errPanelText')}</p>
      <code className="error-panel__detail">{error.message || error.name}</code>
      <div className="error-panel__actions">
        <button type="button" className="btn-primary" onClick={onRetry}>
          {retryLabel ?? t('errPanelRetry')}
        </button>
        <button type="button" className="btn-ghost" onClick={() => window.location.reload()}>
          {t('errPanelReload')}
        </button>
        <span className="flex-1" />
        <button
          type="button"
          className="btn-bare error-panel__quiet"
          onClick={() => setReporting(true)}
        >
          {t('reportTitle')}
        </button>
      </div>
      {reporting && <ReportProblemDialog onClose={() => setReporting(false)} />}
    </div>
  )
}

/** Boundary with the standard panel; for a view, a pane or a dialog. */
export function PartBoundary({
  children,
  resetKeys,
  onReset,
  retryLabel
}: {
  children: ReactNode
  resetKeys?: readonly unknown[]
  onReset?: () => void
  retryLabel?: string
}): React.JSX.Element {
  return (
    <ErrorBoundary
      resetKeys={resetKeys}
      onReset={onReset}
      fallback={({ error, reset }) => (
        <ErrorPanel error={error} onRetry={reset} retryLabel={retryLabel} />
      )}
    >
      {children}
    </ErrorBoundary>
  )
}
