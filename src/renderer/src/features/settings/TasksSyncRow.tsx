import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { cleanIpcError, invoke } from '@renderer/lib/ipc'
import { useT } from '@renderer/lib/i18n'
import { toast } from '@renderer/stores/toast'
import { useTasksSyncSettings } from '@renderer/queries/tasks'
import { Row } from './ui/SettingsUi'

// Settings › Calendar: sync tasks with one CalDAV task list (VTODO); off by default.

export function TasksSyncRow(): React.JSX.Element | null {
  const t = useT()
  const queryClient = useQueryClient()
  const settings = useTasksSyncSettings()
  const [busy, setBusy] = useState(false)
  const lists = settings.data?.lists ?? []
  // Without a calendar account with a VTODO list there's nothing to choose
  if (lists.length === 0 && settings.data?.calendarId == null) return null

  const choose = (value: string): void => {
    setBusy(true)
    invoke('tasks:sync:set', { calendarId: value === '' ? null : Number(value) })
      .catch((err: unknown) =>
        toast.info(cleanIpcError(err instanceof Error ? err.message : String(err)))
      )
      .finally(() => {
        setBusy(false)
        void queryClient.invalidateQueries({ queryKey: ['tasks'] })
      })
  }

  return (
    <Row id="tasksSync" label={t('taskSyncHead')} desc={t('taskSyncNote')}>
      <select
        className="ssel"
        value={settings.data?.calendarId ?? ''}
        disabled={busy}
        aria-label={t('taskSyncHead')}
        onChange={(e) => choose(e.target.value)}
      >
        <option value="">{t('taskSyncOff')}</option>
        {lists.map((l) => (
          <option key={l.calendarId} value={l.calendarId}>
            {l.accountName} / {l.name}
          </option>
        ))}
      </select>
    </Row>
  )
}
