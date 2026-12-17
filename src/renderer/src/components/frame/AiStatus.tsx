import { usePaper } from '@renderer/stores/paper'
import { useT } from '@renderer/lib/i18n'
import { useAiHealth, useLocalOnly } from '@renderer/queries/intel'
import { aiStatusView } from './ai-status'
import { Icon } from './Icon'

/**
 * The owl's models at a glance: a dot in the top bar (green local, purple
 * cloud, red not reachable, grey off). Hover or focus opens it into a pill
 * with the words; a click opens the AI settings.
 */
export function AiStatus(): React.JSX.Element {
  const t = useT()
  const localOnly = useLocalOnly().data === true
  const inSettings = usePaper((s) => s.view === 'settings')
  const health = useAiHealth(localOnly, inSettings).data
  const view = aiStatusView(health, localOnly)
  const label = t(view.label.key, { names: view.label.names ?? '' })
  const status = t(view.status.key, { names: view.status.names ?? '' })
  return (
    <div className="ai-status-slot">
      <button
        type="button"
        className="ai-status"
        data-tone={view.tone}
        aria-label={t('aiStatusAria', { label, status })}
        onClick={() => {
          const paper = usePaper.getState()
          paper.setSetSel('intel')
          paper.setView('settings')
        }}
      >
        <span className="ai-status__dot dot" aria-hidden="true" />
        <span className="ai-status__text" aria-hidden="true">
          {view.tone === 'cloud' && <Icon name="cloud" size={16} />}
          <span className="ai-status__label">{label}</span>
          <span className="ai-status__state">{status}</span>
        </span>
      </button>
    </div>
  )
}
