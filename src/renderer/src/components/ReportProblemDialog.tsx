import { useCallback, useEffect, useMemo, useState } from 'react'
import { errorReportTitle, formatErrorReport } from '@shared/error-log'
import type { InvokeOutput } from '@shared/ipc-contract'
import { invoke } from '@renderer/lib/ipc'
import { useT } from '@renderer/lib/i18n'
import { useEscapeClose } from '@renderer/lib/useEscapeClose'
import { useReportProblem } from '@renderer/stores/report-problem'
import { Icon } from './frame/Icon'

// "Report a problem": shows the local error log as the report text the person
// would share, lets them add what they were doing, and only then copies it or
// opens the issue form. Nothing leaves the device without that click. Works
// without the app's providers, so the crash screen of a whole window can use
// it too.

type Log = InvokeOutput<'errors:list'>

/** App-level instance for the menu and settings entry points. */
export function ReportProblemHost(): React.JSX.Element | null {
  const open = useReportProblem((s) => s.open)
  const setOpen = useReportProblem((s) => s.setOpen)
  const close = useCallback(() => setOpen(false), [setOpen])
  return open ? <ReportProblemDialog onClose={close} /> : null
}

export function ReportProblemDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
  const t = useT()
  const [log, setLog] = useState<Log | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<string | null>(null)
  useEscapeClose(true, onClose)

  const load = useCallback(() => {
    invoke('errors:list', undefined).then(setLog, () => setLoadFailed(true))
  }, [])
  useEffect(load, [load])

  const report = useMemo(
    () => (log ? formatErrorReport(log.entries, log.env, description) : ''),
    [log, description]
  )

  const copy = async (): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(report)
      setStatus(t('reportCopied'))
      return true
    } catch {
      setStatus(t('reportCopyFailed'))
      return false
    }
  }

  const send = async (): Promise<void> => {
    if (!log) return
    // Clipboard first: a long report is cut in the link and pasted from there
    await copy()
    const { opened } = await invoke('errors:openReport', {
      title: errorReportTitle(log.entries),
      body: report
    }).catch(() => ({ opened: false }))
    setStatus(opened ? t('reportOpened') : t('reportOpenFailed'))
  }

  const clear = async (): Promise<void> => {
    await invoke('errors:clear', undefined).catch(() => undefined)
    setStatus(t('reportCleared'))
    load()
  }

  const target = log?.target.kind ?? 'none'

  return (
    <div className="report-scrim" onClick={onClose}>
      <div
        className="overlay-card report-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-problem-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="report-card__head">
          <h2 id="report-problem-title">{t('reportTitle')}</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={t('reportClose')}
            title={t('reportClose')}
          >
            <Icon name="x" size={18} strokeWidth={1.9} />
          </button>
        </div>
        <p className="report-card__text">{t('reportIntro')}</p>

        <label className="report-card__label" htmlFor="report-problem-description">
          {t('reportDescribe')}
        </label>
        <textarea
          id="report-problem-description"
          className="report-card__input"
          rows={3}
          value={description}
          placeholder={t('reportDescribePlaceholder')}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="report-card__label">
          {log ? t('reportPreview', { n: log.entries.length }) : t('reportLoading')}
        </div>
        {loadFailed ? (
          <p className="report-card__text">{t('reportLoadFailed')}</p>
        ) : (
          <pre className="report-card__preview" tabIndex={0}>
            {report}
          </pre>
        )}

        <div className="error-panel__actions">
          {target !== 'none' && (
            <button type="button" className="btn-primary" disabled={!log} onClick={send}>
              {target === 'github' ? t('reportOpenGithub') : t('reportOpenSupport')}
            </button>
          )}
          <button
            type="button"
            className={target === 'none' ? 'btn-primary' : 'btn-ghost'}
            disabled={!log}
            onClick={() => void copy()}
          >
            {t('reportCopy')}
          </button>
          <button
            type="button"
            className="btn-bare error-panel__quiet"
            disabled={!log || log.entries.length === 0}
            onClick={() => void clear()}
          >
            {t('reportClear')}
          </button>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t('reportClose')}
          </button>
        </div>
        <div className="report-card__status" role="status">
          {status}
        </div>
      </div>
    </div>
  )
}
