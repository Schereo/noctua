import { useT } from '@renderer/lib/i18n'
import { CalendarAccountsSection } from '../CalendarAccountsSection'
import { InvitationsSection } from '../InvitationsSection'
import { TasksSyncRow } from '../TasksSyncRow'
import { Block, Group, SettingsPage } from '../ui/SettingsUi'

/** Settings › Calendar: calendar accounts and task sync, invitations and video calls. */
export function CalendarPage(): React.JSX.Element {
  const t = useT()
  return (
    <SettingsPage title={t('setCalendar')} sub={t('setCalendarSub')}>
      <Group id="calendars" title={t('setCalendarsHead')}>
        <Block>
          <CalendarAccountsSection />
        </Block>
        <TasksSyncRow />
      </Group>
      <Group id="invitations" title={t('ivSetHead')}>
        <Block>
          <InvitationsSection />
        </Block>
      </Group>
    </SettingsPage>
  )
}
