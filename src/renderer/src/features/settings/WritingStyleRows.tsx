import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { AccountSummary } from '@shared/types'
import { invoke } from '@renderer/lib/ipc'
import { toast } from '@renderer/stores/toast'
import { useT } from '@renderer/lib/i18n'
import { useStyleMeta, useStyleProfile } from '@renderer/features/paper/useVoiceTag'
import {
  cleanIpcError,
  freshnessOf,
  relearnFailureKey
} from '@renderer/features/paper/account-states'
import { LinkButton, Note, Row, Switch } from './ui/SettingsUi'
import { useSwitchSetting } from './ui/useSetting'

/** "updated today / yesterday / {n} days ago" for the learned style. */
function freshnessLabel(t: ReturnType<typeof useT>, updatedAt: number): string {
  const fresh = freshnessOf(updatedAt, Date.now())
  if (fresh.kind === 'today') return t('updatedToday')
  if (fresh.kind === 'yesterday') return t('updatedYesterday')
  return t('updatedDaysAgo', { n: fresh.days })
}

/**
 * The owl's picture of how this account writes: learn from sent mail (on by
 * default), own rules the owl always follows, and, for experts, relearning
 * now and a sample reply.
 */
export function WritingStyleRows({ account }: { account: AccountSummary }): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const profile = useStyleProfile(account.id)
  const meta = useStyleMeta(account.id)
  const [learn, setLearn] = useSwitchSetting(`ai.style.learn.${account.id}`, true)
  const [training, setTraining] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [rules, setRules] = useState('')
  const [rulesSaved, setRulesSaved] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const [previewing, setPreviewing] = useState(false)
  // Latest and last saved rules: saved on leaving the field and when the page closes
  const latestRules = useRef('')
  const savedRules = useRef('')
  const rulesKey = `ai.styleInstructions.${account.id}`

  useEffect(() => {
    void invoke('settings:get', { key: rulesKey }).then((r) => {
      const value = r.value ?? ''
      latestRules.current = value
      savedRules.current = value.trim()
      setRules(value)
    })
    return () => {
      const value = latestRules.current.trim()
      if (value !== savedRules.current) void invoke('settings:set', { key: rulesKey, value })
    }
  }, [rulesKey])

  const saveRules = (): void => {
    const value = latestRules.current.trim()
    if (value === savedRules.current) return
    void invoke('settings:set', { key: rulesKey, value }).then(() => {
      savedRules.current = value
      setRulesSaved(true)
      setTimeout(() => setRulesSaved(false), 1800)
    })
  }

  const retrain = (): void => {
    if (training) return
    setTraining(true)
    setFailure(null)
    void invoke('ai:refreshStyle', { accountId: account.id })
      .then(({ ok, reason }) => {
        if (ok) {
          toast.info(t('toastVoiceRefreshed'))
          void queryClient.invalidateQueries({ queryKey: ['styleProfile', account.id] })
          void queryClient.invalidateQueries({ queryKey: ['styleMeta', account.id] })
        } else {
          // Blocked drafting task or no sent mail: say why, never a silent success
          setFailure(t(relearnFailureKey(reason)))
        }
      })
      .catch((err) => setFailure(cleanIpcError(err instanceof Error ? err.message : String(err))))
      .finally(() => setTraining(false))
  }

  const runPreview = (): void => {
    if (previewing) return
    setPreviewing(true)
    setPreview(null)
    void invoke('ai:stylePreview', { accountId: account.id })
      .then(({ text }) => setPreview(text))
      .catch((err) => toast.info(err instanceof Error ? err.message : String(err)))
      .finally(() => setPreviewing(false))
  }

  const traits = [
    ...(profile?.style_notes ?? []),
    profile?.formality ?? null,
    (profile?.languages ?? []).join('/')
  ].filter((x): x is string => !!x && x.length > 0)
  const learned = meta
    ? t('setStyleLearned', {
        n: meta.replies.toLocaleString(),
        when: freshnessLabel(t, meta.updatedAt)
      })
    : t('noProfileYet')
  const rulesId = `style-rules-${account.id}`

  return (
    <>
      <Row
        id="style"
        label={t('setLearnStyle')}
        desc={traits.length > 0 ? `${learned} · ${traits.slice(0, 4).join(', ')}` : learned}
      >
        <Switch
          checked={learn}
          onChange={(next) => void setLearn(next)}
          label={t('setLearnStyle')}
        />
      </Row>
      <Row
        id="styleRules"
        label={t('voiceRulesLabel')}
        desc={rulesSaved ? t('voiceRulesSaved') : t('setStyleRulesDesc')}
        labelFor={rulesId}
        below={
          <textarea
            id={rulesId}
            className="sfield sfield--area"
            value={rules}
            rows={2}
            placeholder={t('voiceRulesPh')}
            onChange={(e) => {
              latestRules.current = e.target.value
              setRules(e.target.value)
            }}
            onBlur={saveRules}
            onKeyDown={(e) => e.stopPropagation()}
          />
        }
      />
      <Row
        id="styleRelearn"
        expert
        label={t('setStyleRelearn')}
        desc={t('setStyleRelearnDesc')}
        below={
          <>
            {failure && <Note tone="danger">{failure}</Note>}
            {preview && <blockquote className="sexample">{preview}</blockquote>}
          </>
        }
      >
        <LinkButton onClick={runPreview} disabled={previewing}>
          {previewing ? t('previewRunning') : t('setSampleReply')}
        </LinkButton>
        <LinkButton onClick={retrain} disabled={training}>
          {training ? t('reading') : t('setRelearnNow')}
        </LinkButton>
      </Row>
    </>
  )
}
