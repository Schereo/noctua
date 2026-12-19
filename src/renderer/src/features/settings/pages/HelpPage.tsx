import { useQuery } from '@tanstack/react-query'
import { invoke } from '@renderer/lib/ipc'
import { useT } from '@renderer/lib/i18n'
import { usePaper } from '@renderer/stores/paper'
import { useReportProblem } from '@renderer/stores/report-problem'
import { DiagnosticsPanel } from '../DiagnosticsPanel'
import { Block, Group, LinkButton, Row, SettingsPage } from '../ui/SettingsUi'

/** Settings › Help: shortcuts, reporting a problem, and (expert) diagnostics. */
export function HelpPage(): React.JSX.Element {
  const t = useT()
  const setHelpOpen = usePaper((s) => s.setHelpOpen)
  const reportOpen = useReportProblem((s) => s.open)
  const setReportOpen = useReportProblem((s) => s.setOpen)
  const errors = useQuery({
    // Under 'diagnostics' so "delete measurements" refreshes it too
    queryKey: ['diagnostics', 'errors', reportOpen],
    queryFn: () => invoke('errors:list', undefined)
  })
  const n = errors.data?.entries.length ?? 0
  return (
    <SettingsPage title={t('setHelp')} sub={t('setHelpSub')}>
      <Group id="help" title={t('setHelpHead')}>
        <Row id="shortcuts" label={t('setShortcuts')} desc={t('setShortcutsDesc')}>
          <LinkButton onClick={() => setHelpOpen(true)}>{t('setShow')}</LinkButton>
        </Row>
        <Row
          id="report"
          label={t('reportTitle')}
          desc={
            <>
              {t('reportSettingsText')}
              {n > 0 && <> {t('reportSettingsCount', { n })}.</>}
            </>
          }
        >
          <LinkButton onClick={() => setReportOpen(true)} label={t('reportTitle')}>
            {t('setReport')}
          </LinkButton>
        </Row>
      </Group>
      <Group id="diagnostics" title={t('diagTitle')} expert>
        <Block>
          <DiagnosticsPanel />
        </Block>
      </Group>
    </SettingsPage>
  )
}
