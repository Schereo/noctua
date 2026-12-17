import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { invoke } from '@renderer/lib/ipc'
import { useT } from '@renderer/lib/i18n'
import { toast } from '@renderer/stores/toast'
import { usePaper } from '@renderer/stores/paper'
import { useAccounts } from '@renderer/queries/accounts'
import {
  useAiHealth,
  useAppleFm,
  useLocalOnly,
  useOrKeyStatus,
  useProfiles,
  useTaskAssignments
} from '@renderer/queries/intel'
import { DecisionCard, OnDemandCard, ProvidersCard } from '../AiProvidersSection'
import { TaskModels } from '../ai/TaskModels'
import { errText } from '../ai/ai-settings-util'
import {
  owlModeOf,
  switchToCloudModels,
  switchToLocalModels,
  type LocalSetup,
  type OwlMode
} from '../owl-mode'
import {
  Block,
  Group,
  LinkButton,
  Note,
  Row,
  Segmented,
  Select,
  SettingsPage,
  StatusLine,
  Switch
} from '../ui/SettingsUi'
import { useExpertSettings, useSetting, useSwitchSetting } from '../ui/useSetting'

/** Model id without its "provider/" prefix, as people know it. */
const short = (id: string): string => id.split('/').pop() ?? id

function useOwl(): {
  on: boolean
  setOn: (next: boolean) => Promise<void>
  mode: OwlMode
} {
  const [on, setOn] = useSwitchSetting('ai.enabled', true)
  const assignments = useTaskAssignments()
  const profiles = useProfiles()
  return { on, setOn, mode: owlModeOf(on, assignments.data, profiles.data) }
}

/** One line on top: is the owl working, where, and with which models. */
function OwlStatus({ mode }: { mode: OwlMode }): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const localOnly = useLocalOnly().data === true
  const health = useAiHealth(localOnly, true)
  const assignments = useTaskAssignments().data
  const profiles = useProfiles().data
  const [testing, setTesting] = useState(false)
  const test = (): void => {
    setTesting(true)
    void invoke('ai:health', { force: true })
      .then((data) => queryClient.setQueryData(['ai', 'health', localOnly, true], data))
      .finally(() => setTesting(false))
  }
  if (mode === 'off') {
    return <StatusLine tone="off" title={t('setOwlOffTitle')} detail={t('setOwlOffDetail')} />
  }
  const draft = assignments?.draft
  const triage = assignments?.triage
  const blocked = draft?.blocked ?? null
  const writer = profiles?.find((p) => p.id === draft?.profileId)?.name ?? ''
  const detail =
    draft && triage && triage.model === draft.model
      ? t('setOwlSortsWrites', { who: writer, model: short(draft.model) })
      : t('setOwlSortsAndWrites', {
          who: writer,
          sort: triage?.profileId === 'apple' ? 'Apple' : short(triage?.model ?? ''),
          write: short(draft?.model ?? '')
        })
  const down = health.data?.state === 'unreachable'
  const tone = blocked || down ? 'down' : mode === 'local' ? 'ok' : 'cloud'
  const title = blocked
    ? t(blocked === 'no-key' ? 'setOwlNeedsKey' : 'setOwlBlocked')
    : down
      ? t('setOwlDown', {
          names: (health.data?.providers ?? [])
            .filter((p) => !p.ok)
            .map((p) => p.name)
            .join(', ')
        })
      : t(mode === 'local' ? 'setOwlWorkingLocal' : 'setOwlWorkingCloud')
  return (
    <StatusLine tone={tone} title={title} detail={detail}>
      <LinkButton onClick={test} disabled={testing}>
        {testing ? t('setChecking') : t('setTest')}
      </LinkButton>
    </StatusLine>
  )
}

/** OpenRouter key: saved in the keychain, or a field to paste one. */
function OpenRouterKeyRow(): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const accounts = useAccounts()
  const hasKey = useOrKeyStatus().data?.hasKey === true
  const [editing, setEditing] = useState(false)
  const [key, setKey] = useState('')
  // A key saved later catches up style learning that onboarding skipped
  const resumeStyleTraining = async (): Promise<void> => {
    for (const a of accounts.data ?? []) {
      const r = await invoke('settings:get', { key: `ai.styleProfile.${a.id}` })
      if (r.value) continue
      void invoke('ai:refreshStyle', { accountId: a.id })
        .then(({ ok }) => {
          if (ok) void queryClient.invalidateQueries({ queryKey: ['styleProfile', a.id] })
        })
        .catch(() => {})
    }
  }
  const save = (): void => {
    const k = key.trim()
    if (!k.startsWith('sk-or-') || k.length <= 14) {
      toast.info(t('toastKeyInvalid'))
      return
    }
    void invoke('ai:profiles:setKey', { id: 'openrouter', key: k }).then(() => {
      setKey('')
      setEditing(false)
      toast.info(t('toastKeySaved'))
      void queryClient.invalidateQueries({ queryKey: ['ai'] })
      void resumeStyleTraining()
    })
  }
  const field = (
    <form
      className="flex items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <input
        className="sfield"
        type="password"
        placeholder="sk-or-v1-…"
        aria-label={t('setOrKey')}
        value={key}
        onChange={(e) => setKey(e.target.value)}
        onKeyDown={(e) => e.stopPropagation()}
      />
      <button type="submit" className="slink">
        {t('save')}
      </button>
    </form>
  )
  return (
    <Row
      id="openrouterKey"
      label={t('setOrKey')}
      desc={hasKey ? t('setOrKeySaved') : t('setOrKeyDesc')}
    >
      {hasKey && !editing ? (
        <LinkButton onClick={() => setEditing(true)}>{t('setReplace')}</LinkButton>
      ) : (
        field
      )}
    </Row>
  )
}

/** The provider sorting and drafting run on, when it is not OpenRouter. */
function ServerRow({ mode }: { mode: OwlMode }): React.JSX.Element | null {
  const t = useT()
  const [, setExpert] = useExpertSettings()
  const assignments = useTaskAssignments().data
  const profile = useProfiles().data?.find((p) => p.id === assignments?.draft.profileId)
  if (!profile || profile.preset === 'openrouter') return null
  let host = profile.baseUrl
  try {
    host = new URL(profile.baseUrl).host
  } catch {
    // shown as saved
  }
  return (
    <Row
      id="server"
      label={mode === 'local' ? t('setServerLocal', { name: profile.name }) : profile.name}
      desc={mode === 'local' ? t('setServerLocalDesc', { host }) : host}
    >
      <LinkButton
        onClick={() => {
          void setExpert(true)
          usePaper.getState().openSettings('owl', 'providers')
        }}
      >
        {t('setChange')}
      </LinkButton>
    </Row>
  )
}

function WhereRows(): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const { setOn, mode } = useOwl()
  const profiles = useProfiles()
  const localOnly = useLocalOnly().data === true
  const draftProfile = useTaskAssignments().data?.draft.profileId
  const [busy, setBusy] = useState(false)
  const [localProblem, setLocalProblem] = useState<Extract<LocalSetup, { ok: false }>['reason']>()

  const change = async (next: OwlMode): Promise<void> => {
    if (next === mode || busy) return
    setLocalProblem(undefined)
    setBusy(true)
    try {
      if (next === 'off') {
        await setOn(false)
      } else if (next === 'local') {
        const result = await switchToLocalModels(profiles.data ?? [])
        if (!result.ok) {
          setLocalProblem(result.reason)
          return
        }
        await setOn(true)
      } else {
        await switchToCloudModels()
        await setOn(true)
      }
    } catch (err) {
      toast.info(errText(err))
    } finally {
      setBusy(false)
      void queryClient.invalidateQueries({ queryKey: ['ai'] })
    }
  }

  return (
    <>
      <Row id="owlMode" label={t('setOwlWhere')} desc={t(`setOwlWhere_${mode}`)}>
        <Segmented
          label={t('setOwlWhere')}
          value={mode}
          onChange={(next) => void change(next)}
          choices={[
            { value: 'off', label: t('setOwlOff') },
            { value: 'local', label: t('setOwlLocal') },
            { value: 'cloud', label: t('setOwlCloud') }
          ]}
        />
      </Row>
      {localProblem && (
        <Note tone="danger">
          {t(localProblem === 'no-server' ? 'setNoLocalServer' : 'setNoLocalModel')}
        </Note>
      )}
      {mode === 'cloud' && localOnly && <Note tone="danger">{t('setCloudLocalOnly')}</Note>}
      {mode !== 'off' && <ServerRow mode={mode} />}
      {mode === 'cloud' && draftProfile === 'openrouter' && <OpenRouterKeyRow />}
    </>
  )
}

const WAIT_DAYS = ['2', '3', '5', '7', '10', '14', '21'] as const

function DutiesRows(): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const [tasks, setTasks] = useSwitchSetting('tasks.autoCreate', true)
  const [followups, setFollowups] = useSwitchSetting('followup.enabled', true)
  const [waitDays, setWaitDays] = useSetting('followup.waitDays', '3')
  const [calendar, setCalendar] = useSwitchSetting('ai.draftUseCalendar', true)
  const calendars = useQuery({
    queryKey: ['calendar:accounts'],
    queryFn: () => invoke('calendar:accounts:list', undefined),
    staleTime: 60_000,
    retry: false
  })
  const hasCalendar = (calendars.data?.accounts.length ?? 0) > 0
  const days = WAIT_DAYS.map((d) => ({ value: d as string, label: t('followupDays', { n: d }) }))
  if (!WAIT_DAYS.some((d) => d === waitDays)) {
    days.unshift({ value: waitDays, label: t('followupDays', { n: waitDays }) })
  }
  return (
    <>
      <Note>{t('setOwlAlwaysOn')}</Note>
      <Row id="tasksAuto" label={t('setTasksAuto')} desc={t('setTasksAutoDesc')}>
        <Switch
          checked={tasks}
          label={t('setTasksAuto')}
          onChange={(next) =>
            void setTasks(next).then(() => {
              void queryClient.invalidateQueries({ queryKey: ['threads'] })
              void queryClient.invalidateQueries({ queryKey: ['tasks'] })
            })
          }
        />
      </Row>
      <Row id="followups" label={t('setFollowups')} desc={t('setFollowupsDesc')}>
        <Switch
          checked={followups}
          label={t('setFollowups')}
          onChange={(next) =>
            void setFollowups(next).then(() =>
              queryClient.invalidateQueries({ queryKey: ['followups'] })
            )
          }
        />
      </Row>
      {followups && (
        <Row id="followupDays" sub label={t('setRemindAfter')}>
          <Select
            label={t('setRemindAfter')}
            value={waitDays}
            choices={days}
            onChange={(next) =>
              void setWaitDays(next).then(() =>
                queryClient.invalidateQueries({ queryKey: ['followups'] })
              )
            }
          />
        </Row>
      )}
      {hasCalendar && (
        <Row id="draftCalendar" label={t('setDraftCalendar')} desc={t('setDraftCalendarDesc')}>
          <Switch
            checked={calendar}
            label={t('setDraftCalendar')}
            onChange={(next) => void setCalendar(next)}
          />
        </Row>
      )}
    </>
  )
}

/** Dictation (⌘D): Apple's speech recognition on this Mac, or a provider that transcribes. */
function DictationRow(): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const assignment = useTaskAssignments().data?.stt
  const profiles = useProfiles().data ?? []
  const localOnly = useLocalOnly().data === true
  const apple = useAppleFm().data
  const appleOffered = apple !== undefined && apple.state !== 'device-unsupported'
  const choices = [
    ...(appleOffered ? [{ value: 'apple', label: t('setDictationApple') }] : []),
    ...profiles.filter((p) => p.isLocal || !localOnly).map((p) => ({ value: p.id, label: p.name }))
  ]
  const current = assignment?.profileId ?? ''
  if (current && !choices.some((c) => c.value === current)) {
    choices.unshift({ value: current, label: current })
  }
  const change = (profileId: string): void => {
    void invoke('ai:tasks:set', { task: 'stt', profileId, model: '' })
      .catch((err) => toast.info(errText(err)))
      .finally(() => void queryClient.invalidateQueries({ queryKey: ['ai'] }))
  }
  const desc =
    current === 'apple'
      ? t('setDictationAppleDesc')
      : assignment?.blocked
        ? t('setDictationBlocked')
        : t('setDictationProviderDesc')
  return (
    <Row id="dictation" label={t('setDictation')} desc={desc}>
      <Select label={t('setDictation')} value={current} choices={choices} onChange={change} />
    </Row>
  )
}

function FineTuningRows(): React.JSX.Element {
  const t = useT()
  const [zdr, setZdr] = useSwitchSetting('ai.zdrOnly', true)
  const [thinking, setThinking] = useSetting('ai.localThinking', 'off')
  return (
    <>
      <Row id="zdr" label={t('setZdr')} desc={t('setZdrDesc')}>
        <Switch checked={zdr} label={t('setZdr')} onChange={(next) => void setZdr(next)} />
      </Row>
      <Row id="localThinking" label={t('setLocalThinking')} desc={t('setLocalThinkingDesc')}>
        <Switch
          checked={thinking === 'writing'}
          label={t('setLocalThinking')}
          onChange={(next) => void setThinking(next ? 'writing' : 'off')}
        />
      </Row>
      <Block id="searchModel">
        <OnDemandCard />
      </Block>
    </>
  )
}

/** Settings › Owl: on or off and where it thinks, what it does, dictation; models for experts. */
export function OwlPage(): React.JSX.Element {
  const t = useT()
  const { mode } = useOwl()
  return (
    <SettingsPage title={t('setOwl')} sub={t('setOwlSub')}>
      <OwlStatus mode={mode} />
      <Group id="where" title={t('setOwlWhereHead')}>
        <WhereRows />
      </Group>
      {mode !== 'off' && (
        <Group id="duties" title={t('setOwlDoesHead')}>
          <DutiesRows />
        </Group>
      )}
      <Group id="dictationGroup" title={t('setDictationHead')}>
        <DictationRow />
      </Group>
      <Group id="providers" expert title={t('setProvidersHead')}>
        <Block>
          <ProvidersCard />
        </Block>
      </Group>
      {mode !== 'off' && (
        <Group id="models" expert title={t('setModelsHead')}>
          <Row
            id="modelSort"
            label={t('setModelSort')}
            desc={t('setModelSortDesc')}
            below={<TaskModels kind="scan" />}
          />
          <Row
            id="modelWrite"
            label={t('setModelWrite')}
            desc={t('setModelWriteDesc')}
            below={<TaskModels kind="write" />}
          />
          <Row
            id="modelDecision"
            label={t('setModelDecision')}
            desc={t('setModelDecisionDesc')}
            below={<DecisionCard />}
          />
        </Group>
      )}
      <Group id="modelDictation" expert title={t('setModelDictationHead')}>
        <Block>
          <TaskModels kind="stt" />
        </Block>
      </Group>
      <Group id="fineTuning" expert title={t('setFineTuningHead')}>
        <FineTuningRows />
      </Group>
    </SettingsPage>
  )
}
