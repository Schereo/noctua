import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { invoke } from '@renderer/lib/ipc'
import {
  useProfileModels,
  useProfiles,
  useTaskAssignments,
  type AiTaskName
} from '@renderer/queries/intel'
import { toast } from '@renderer/stores/toast'
import { useT } from '@renderer/lib/i18n'
import { ProfileModelPicker, TaskProviderPicker } from './ModelPickers'

/**
 * Custom OpenRouter model (M86): type freely, test with a sample mail,
 * adopt only after the test passes. The contract checks the model ID
 * format; here only a friendly pre-check.
 */
function CustomModelRow({ onPick }: { onPick: (id: string) => void }): React.JSX.Element {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [id, setId] = useState('')
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<{
    ok: boolean
    latencyMs: number
    costUsd: number | null
    detail: string | null
  } | null>(null)

  const valid = /^[\w.:-]+\/[\w.:-]+$/.test(id.trim())
  const runTest = (): void => {
    if (!valid || testing) return
    setTesting(true)
    setResult(null)
    void invoke('ai:testModel', { profileId: 'openrouter', model: id.trim() })
      .then(setResult)
      .catch((err) =>
        setResult({
          ok: false,
          latencyMs: 0,
          costUsd: null,
          detail: err instanceof Error ? err.message : String(err)
        })
      )
      .finally(() => setTesting(false))
  }

  if (!open) {
    return (
      <button
        type="button"
        className="text-btn self-start"
        style={{ marginTop: 2, borderBottom: '1px solid var(--hairline)' }}
        onClick={() => setOpen(true)}
      >
        {t('customModelToggle')}
      </button>
    )
  }
  return (
    <div
      className="flex flex-col gap-2"
      style={{ border: '1px dashed var(--hairline)', padding: 10 }}
    >
      <div
        style={{
          font: '400 var(--fs-xs)/1.5 var(--serif)',
          fontStyle: 'italic',
          color: 'var(--secondary)'
        }}
      >
        {t('customModelNote')}
      </div>
      <div className="flex gap-2">
        <input
          value={id}
          onChange={(e) => {
            setId(e.target.value)
            setResult(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') runTest()
            e.stopPropagation()
          }}
          placeholder={t('customModelPh')}
          className="paper-input flex-1"
        />
        <button
          type="button"
          className="btn-bare flex-none"
          onClick={runTest}
          disabled={!valid || testing}
          style={{
            font: '500 var(--fs-xs) var(--mono)',
            padding: '6px 12px',
            ...(valid && !testing
              ? { color: 'var(--on-accent)', background: 'var(--accent)' }
              : { color: 'var(--faint)', border: '1px solid var(--hairline)' })
          }}
        >
          {testing ? '···' : t('customModelTest')}
        </button>
      </div>
      {result && (
        <div
          className="flex items-center gap-2.5"
          style={{
            font: '400 var(--fs-xs) var(--mono)',
            color: result.ok ? 'var(--ac)' : 'var(--muted)'
          }}
        >
          <span className="min-w-0 flex-1">
            {result.ok
              ? t('customModelOk', {
                  ms: result.latencyMs.toLocaleString('de-DE'),
                  cost: result.costUsd != null ? `$${result.costUsd.toFixed(4)}` : '?'
                })
              : `✗ ${result.detail ?? t('customModelFailed')}`}
          </span>
          {result.ok && (
            <button
              type="button"
              className="btn-bare flex-none"
              onClick={() => onPick(id.trim())}
              style={{
                font: '500 var(--fs-xs) var(--mono)',
                color: 'var(--on-accent)',
                background: 'var(--accent)',
                padding: '4px 10px'
              }}
            >
              {t('customModelApply')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function ModelList({
  kind,
  current,
  onPick
}: {
  kind: 'scan' | 'write' | 'stt'
  current: string
  onPick: (id: string) => void
}): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const catalog = useProfileModels('openrouter')
  const catalogModels = catalog.data?.models
  const rows = useMemo(() => {
    // Drop niche variants (image/video/realtime, special SKUs)
    const NICHE = /(image|video|realtime|tts|transcribe|search|-fast|computer-use)/
    const models =
      kind === 'stt'
        ? (catalogModels ?? []).filter((m) => m.audioIn && !/(image|video|realtime)/.test(m.id))
        : (catalogModels ?? []).filter(
            (m) =>
              !m.audioIn &&
              !/audio/.test(m.id) &&
              !NICHE.test(m.id) &&
              (kind === 'scan' || (m.promptPerM <= 25 && m.context >= 100_000))
          )
    const byProvider = new Map<string, typeof models>()
    for (const m of models) {
      const prov = m.id.split('/')[0]
      byProvider.set(prov, [...(byProvider.get(prov) ?? []), m])
    }
    let pick: typeof models = []
    if (kind === 'stt') {
      // cheapest audio models, max 2 per provider
      const perProv = new Map<string, number>()
      pick = [...models]
        .sort((a, b) => a.promptPerM - b.promptPerM)
        .filter((m) => {
          const prov = m.id.split('/')[0]
          const n = perProv.get(prov) ?? 0
          if (n >= 2) return false
          perProv.set(prov, n + 1)
          return true
        })
        .slice(0, 5)
    } else if (kind === 'scan') {
      // cheapest per provider, then the 4 cheapest globally
      for (const list of byProvider.values()) {
        pick.push([...list].sort((a, b) => a.promptPerM - b.promptPerM)[0])
      }
      pick = pick.sort((a, b) => a.promptPerM - b.promptPerM).slice(0, 4)
    } else {
      // flagship per provider (most expensive), the 4 strongest
      for (const list of byProvider.values()) {
        pick.push([...list].sort((a, b) => b.promptPerM - a.promptPerM)[0])
      }
      pick = pick.sort((a, b) => b.promptPerM - a.promptPerM).slice(0, 4)
    }
    // always offer the current model
    if (current && !pick.some((m) => m.id === current)) {
      const cur = models.find((m) => m.id === current)
      pick = [
        ...(cur
          ? [cur]
          : [{ id: current, promptPerM: 0, completionPerM: 0, context: 0, audioIn: false }]),
        ...pick
      ].slice(0, 5)
    }
    return pick
  }, [catalogModels, kind, current])

  return (
    <div className="flex flex-col gap-1.5" style={{ marginTop: 10 }}>
      {rows.map((m) => {
        const seld = m.id === current
        return (
          <div
            key={m.id}
            onClick={() => onPick(m.id)}
            className="flex cursor-pointer items-center gap-2.5"
            style={{
              padding: '7px 10px',
              border: `1px solid ${seld ? 'var(--ink)' : 'var(--hairline)'}`,
              background: seld ? 'var(--sheet)' : 'transparent'
            }}
          >
            <span
              className="flex flex-none items-center justify-center"
              style={{ width: 11, height: 11, border: '1.5px solid var(--border-strong)' }}
            >
              {seld && <span style={{ width: 5, height: 5, background: 'var(--ink)' }} />}
            </span>
            <span style={{ font: '500 var(--fs-xs) var(--mono)', color: 'var(--ink)' }}>
              {m.id}
            </span>
            <span
              className="flex-1"
              style={{
                font: '400 var(--fs-xs) var(--serif)',
                fontStyle: 'italic',
                color: 'var(--secondary)'
              }}
            >
              {m.context > 0 ? `${Math.round(m.context / 1000)}k context` : ''}
            </span>
            {m.promptPerM > 0 && (
              <span
                className="flex-none"
                style={{
                  font: '400 var(--fs-xs) var(--mono)',
                  color: 'var(--muted)',
                  border: '1px solid var(--hairline)',
                  padding: '0 5px'
                }}
              >
                ${m.promptPerM}/M
              </span>
            )}
          </div>
        )
      })}
      {catalog.isLoading && (
        <span style={{ font: '400 var(--fs-xs) var(--mono)', color: 'var(--faint)' }}>…</span>
      )}
      {/* Local only: the catalog never loads automatically — only on click */}
      {catalog.data?.skipped && (
        <div className="flex items-center gap-2">
          <span style={{ font: '400 var(--fs-xs) var(--mono)', color: 'var(--faint)' }}>
            {t('modelListSkipped')}
          </span>
          <button
            type="button"
            className="text-btn"
            style={{ borderBottom: '1px solid var(--hairline)' }}
            onClick={() =>
              void invoke('ai:profileModels', {
                profileId: 'openrouter',
                manual: true,
                kind: 'chat'
              }).then((data) =>
                queryClient.setQueryData(['ai', 'profileModels', 'openrouter'], data)
              )
            }
          >
            {t('modelListLoad')}
          </button>
        </div>
      )}
      {kind !== 'stt' && <CustomModelRow onPick={onPick} />}
    </div>
  )
}

const TASK_OF = { scan: 'triage', write: 'draft', stt: 'stt' } as const

/**
 * Provider and model of one task (sorting, writing or dictation): OpenRouter
 * gets a short curated list, other providers their own /models list.
 */
export function TaskModels({ kind }: { kind: 'scan' | 'write' | 'stt' }): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const profiles = useProfiles()
  const assignments = useTaskAssignments()
  const task: AiTaskName = TASK_OF[kind]
  const a = assignments.data?.[task]

  // The profile stays, only the model changes
  const pick = (id: string): void => {
    const profileId = a?.profileId ?? 'openrouter'
    void invoke('ai:tasks:set', { task, profileId, model: id }).then(() => {
      const model = id.split('/')[1] ?? id
      toast.info(
        kind === 'scan'
          ? t('toastScanModel', { model })
          : kind === 'write'
            ? t('toastWriteModel', { model })
            : t('toastSttModel', { model })
      )
      void queryClient.invalidateQueries({ queryKey: ['ai'] })
    })
  }

  const models = ((): React.JSX.Element | null => {
    if (!a) return null
    if (a.profileId === 'apple') {
      return (
        <div className="mmeta" style={{ marginTop: 8 }}>
          {kind === 'stt' ? t('taskAppleNote') : t('fmCloudDimmed')}
        </div>
      )
    }
    const profile = profiles.data?.find((p) => p.id === a.profileId)
    if (!profile) return null
    if (profile.preset === 'openrouter') {
      return <ModelList kind={kind} current={a.model} onPick={pick} />
    }
    return <ProfileModelPicker task={task} profile={profile} current={a.model} onPick={pick} />
  })()

  return (
    <>
      <TaskProviderPicker task={task} />
      {models}
    </>
  )
}
