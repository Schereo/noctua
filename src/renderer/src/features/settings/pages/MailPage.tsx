import { useT } from '@renderer/lib/i18n'
import { usePaper } from '@renderer/stores/paper'
import { RulesSection } from '../RulesSection'
import { useOwlOn } from '../owl-mode'
import { Block, Group, Note, Row, SettingsPage, Switch } from '../ui/SettingsUi'
import { useSwitchSetting } from '../ui/useSetting'

/** Settings › Mail: how the inbox is shown, junk, and the owl's rules. */
export function MailPage(): React.JSX.Element {
  const t = useT()
  const owlOn = useOwlOn()
  const showFolders = usePaper((s) => s.showFolders)
  const setShowFolders = usePaper((s) => s.setShowFolders)
  const [autoJunk, setAutoJunk] = useSwitchSetting('security.autoJunk', false)
  return (
    <SettingsPage title={t('setMail')} sub={t('setMailSub')}>
      <Group id="inbox" title={t('setInboxHead')}>
        <Row id="showFolders" label={t('showFoldersLabel')} desc={t('setShowFoldersDesc')}>
          <Switch checked={showFolders} onChange={setShowFolders} label={t('showFoldersLabel')} />
        </Row>
        {owlOn && (
          <Row id="autoJunk" label={t('setAutoJunk')} desc={t('setAutoJunkDesc')}>
            <Switch
              checked={autoJunk}
              onChange={(next) => void setAutoJunk(next)}
              label={t('setAutoJunk')}
            />
          </Row>
        )}
        <Note>{t('junkAlwaysNote')}</Note>
      </Group>
      {owlOn && (
        <Group id="rules" title={t('rulesHead')}>
          <Note>{t('setRulesDesc')}</Note>
          <Block>
            <RulesSection />
          </Block>
        </Group>
      )}
    </SettingsPage>
  )
}
