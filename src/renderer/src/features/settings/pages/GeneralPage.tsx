import { useState } from 'react'
import { invoke } from '@renderer/lib/ipc'
import { useI18n, useT } from '@renderer/lib/i18n'
import { useAppVersion } from '@renderer/queries/app'
import { useLocalOnly } from '@renderer/queries/intel'
import { TEXT_SIZES, usePaper, type TextSize } from '@renderer/stores/paper'
import { PANE_LIMITS } from '@renderer/features/paper/pane-layout'
import { cleanIpcError } from '@renderer/features/paper/account-states'
import { describeUpdateCheck } from '@renderer/features/updates/update-notices'
import { ThemePicker } from '@renderer/features/appearance/AppearanceControls'
import { COLOR_MODES, type ColorMode } from '@renderer/theme/themes'
import type { StringKey } from '@renderer/i18n/strings'
import { Group, LinkButton, Row, Segmented, Select, SettingsPage, Switch } from '../ui/SettingsUi'
import { useExpertSettings, useSwitchSetting } from '../ui/useSetting'

const MODE_LABEL: Record<ColorMode, StringKey> = {
  light: 'modeLight',
  dark: 'modeDark',
  system: 'setModeSystem'
}
const TEXT_SIZE_LABEL: Record<TextSize, StringKey> = {
  default: 'textSizeDefault',
  large: 'textSizeLarge',
  larger: 'textSizeLarger'
}

function UpdateRows(): React.JSX.Element {
  const t = useT()
  const version = useAppVersion().data?.app
  const localOnly = useLocalOnly().data === true
  const [auto, setAuto] = useSwitchSetting('updates.autoCheck', true)
  const [checking, setChecking] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const checkNow = (): void => {
    setChecking(true)
    setStatus(null)
    void invoke('updates:checkNow', undefined)
      .then((r) => setStatus(describeUpdateCheck(r)))
      .catch((err: unknown) =>
        setStatus(cleanIpcError(err instanceof Error ? err.message : String(err)))
      )
      .finally(() => setChecking(false))
  }
  return (
    <>
      <Row
        id="autoUpdate"
        label={t('setAutoUpdate')}
        // Local only wins; the switch keeps its value for when it is off again
        desc={localOnly ? t('setAutoUpdateLocalOnly') : t('setAutoUpdateDesc')}
      >
        <Switch
          checked={auto && !localOnly}
          disabled={localOnly}
          onChange={(next) => void setAuto(next)}
          label={t('setAutoUpdate')}
        />
      </Row>
      <Row
        id="version"
        label={version ? t('setVersion', { v: version }) : t('setVersionUnknown')}
        desc={status ?? t('setUpdatePrivacy')}
      >
        <LinkButton onClick={checkNow} disabled={checking}>
          {checking ? t('setChecking') : t('setCheckNow')}
        </LinkButton>
      </Row>
    </>
  )
}

/** Settings › General: language, look, updates, keyboard and the expert switch. */
export function GeneralPage(): React.JSX.Element {
  const t = useT()
  const lang = useI18n((s) => s.lang)
  const setLang = useI18n((s) => s.setLang)
  const mode = usePaper((s) => s.colorMode)
  const setMode = usePaper((s) => s.setColorMode)
  const textSize = usePaper((s) => s.textSize)
  const setTextSize = usePaper((s) => s.setTextSize)
  const density = usePaper((s) => s.density)
  const setDensity = usePaper((s) => s.setDensity)
  const singleKeys = usePaper((s) => s.singleKeys)
  const setSingleKeys = usePaper((s) => s.setSingleKeys)
  const [expert, setExpert] = useExpertSettings()
  const resetPaneWidths = (): void => {
    const { setPaneWidth } = usePaper.getState()
    for (const id of ['list', 'rail'] as const) {
      setPaneWidth(id, PANE_LIMITS[id].default, id === 'rail')
    }
  }
  return (
    <SettingsPage title={t('setGeneral')} sub={t('setGeneralSub')}>
      <Group id="language" title={t('setLanguageHead')}>
        <Row id="language" label={t('setLanguage')}>
          <Select
            label={t('setLanguage')}
            value={lang}
            onChange={setLang}
            choices={[
              { value: 'en', label: 'English' },
              { value: 'de', label: 'Deutsch' }
            ]}
          />
        </Row>
      </Group>

      <Group id="appearance" title={t('appearanceHead')}>
        <Row
          id="theme"
          label={t('themePickHead')}
          below={<ThemePicker withDescriptions={false} />}
        />
        <Row id="mode" label={t('modeHead')}>
          <Segmented
            label={t('modeHead')}
            value={mode}
            onChange={setMode}
            choices={COLOR_MODES.map((m) => ({ value: m, label: t(MODE_LABEL[m]) }))}
          />
        </Row>
        <Row id="textSize" label={t('textSizeHead')} desc={t('textSizeHint')}>
          <Segmented
            label={t('textSizeHead')}
            value={textSize}
            onChange={setTextSize}
            choices={TEXT_SIZES.map((s) => ({ value: s, label: t(TEXT_SIZE_LABEL[s]) }))}
          />
        </Row>
        <Row id="density" label={t('densityHead')} desc={t('densityHint')}>
          <Segmented
            label={t('densityHead')}
            value={density}
            onChange={setDensity}
            choices={[
              { value: 'comfortable', label: t('densityComfortable') },
              { value: 'compact', label: t('densityCompact') }
            ]}
          />
        </Row>
        <Row id="paneWidths" expert label={t('setPaneWidths')} desc={t('setPaneWidthsDesc')}>
          <LinkButton onClick={resetPaneWidths}>{t('panesReset')}</LinkButton>
        </Row>
      </Group>

      <Group id="updates" title={t('updatesHead')}>
        <UpdateRows />
      </Group>

      <Group id="keyboard" title={t('keyboardHead')}>
        <Row id="singleKeys" label={t('singleKeysLabel')} desc={t('setSingleKeysDesc')}>
          <Switch checked={singleKeys} onChange={setSingleKeys} label={t('singleKeysLabel')} />
        </Row>
      </Group>

      <Group id="expert" title={t('setExpertHead')}>
        <Row id="expert" label={t('setExpertLabel')} desc={t('setExpertDesc')}>
          <Switch
            checked={expert}
            onChange={(next) => void setExpert(next)}
            label={t('setExpertLabel')}
          />
        </Row>
      </Group>
    </SettingsPage>
  )
}
