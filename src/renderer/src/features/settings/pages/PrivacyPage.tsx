import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { invoke } from '@renderer/lib/ipc'
import { useT } from '@renderer/lib/i18n'
import { toast } from '@renderer/stores/toast'
import { useLocalOnly } from '@renderer/queries/intel'
import { EncryptionSection } from '../EncryptionSection'
import { NetworkConnections } from '../NetworkConnections'
import { errText } from '../ai/ai-settings-util'
import { Block, Group, LinkButton, Note, Row, Select, SettingsPage, Switch } from '../ui/SettingsUi'
import { useSwitchSetting } from '../ui/useSetting'

/** Local only: nothing leaves this Mac except the mail servers. */
function LocalOnlyRow(): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const on = useLocalOnly().data === true
  const toggle = (next: boolean): void => {
    void invoke('privacy:setLocalOnly', { localOnly: next })
      .then(({ localOnly }) => {
        toast.info(localOnly ? t('toastLocalOnlyOn') : t('toastLocalOnlyOff'))
        // affects AI assignment, model lists, remote images and search
        for (const key of ['privacy', 'ai', 'thread', 'search']) {
          void queryClient.invalidateQueries({ queryKey: [key] })
        }
      })
      .catch((err) => toast.info(errText(err)))
  }
  return (
    <Row id="localOnly" label={t('setLocalOnly')} desc={t('setLocalOnlyDesc')}>
      <Switch checked={on} onChange={toggle} label={t('setLocalOnly')} />
    </Row>
  )
}

function EmailRows(): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  // Remote images: blocked unless explicitly '1' (load automatically)
  const [loadImages, setLoadImages] = useSwitchSetting('mail.remoteImagesDefault', false)
  const [verifiedOnly, setVerifiedOnly] = useSwitchSetting('mail.remoteImagesVerifiedOnly', true)
  const [stripTracking, setStripTracking] = useSwitchSetting('privacy.stripLinkTracking', true)
  const [hideNotify, setHideNotify] = useSwitchSetting('notifications.hideContent', true)
  const reloadThread = (): void => void queryClient.invalidateQueries({ queryKey: ['thread'] })
  return (
    <>
      <Row id="remoteImages" label={t('setBlockImages')} desc={t('setBlockImagesDesc')}>
        <Switch
          checked={!loadImages}
          label={t('setBlockImages')}
          onChange={(block) => void setLoadImages(!block).then(reloadThread)}
        />
      </Row>
      {!loadImages && (
        <Row id="verifiedOnly" sub label={t('setVerifiedOnly')} desc={t('setVerifiedOnlyDesc')}>
          <Switch
            checked={verifiedOnly}
            label={t('setVerifiedOnly')}
            onChange={(next) => void setVerifiedOnly(next).then(reloadThread)}
          />
        </Row>
      )}
      <Row id="linkTracking" label={t('setLinkTracking')} desc={t('setLinkTrackingDesc')}>
        <Switch
          checked={stripTracking}
          label={t('setLinkTracking')}
          onChange={(next) => void setStripTracking(next)}
        />
      </Row>
      <Row id="hideNotify" label={t('setHideNotify')} desc={t('setHideNotifyDesc')}>
        <Switch
          checked={hideNotify}
          label={t('setHideNotify')}
          onChange={(next) => void setHideNotify(next)}
        />
      </Row>
    </>
  )
}

const APP_LOCK_MINUTES = [0, 1, 5, 15, 60] as const

/** App lock: off by default; Touch ID where it works, always a password as fallback. */
function AppLockRows(): React.JSX.Element | null {
  const t = useT()
  const queryClient = useQueryClient()
  const status = useQuery({
    queryKey: ['app-lock'],
    queryFn: () => invoke('appLock:status', undefined)
  })
  const [error, setError] = useState<string | null>(null)
  // Switching on (or changing the password) opens a small password form
  const [setting, setSetting] = useState(false)
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const s = status.data
  if (!s) return null
  const on = s.enabled
  const configure = (
    opts: { enabled?: boolean; minutes?: number; password?: string },
    done?: () => void
  ): void => {
    setError(null)
    void invoke('appLock:configure', opts).then((r) => {
      if (!r.ok) setError(t(r.error === 'password' ? 'appLockPasswordShort' : 'appLockFailed'))
      else done?.()
      void queryClient.invalidateQueries({ queryKey: ['app-lock'] })
    })
  }
  const savePassword = (event: React.FormEvent): void => {
    event.preventDefault()
    if (first.length < 6) return setError(t('appLockPasswordShort'))
    if (first !== second) return setError(t('appLockPasswordMismatch'))
    configure({ ...(on ? {} : { enabled: true }), password: first }, () => {
      setSetting(false)
      setFirst('')
      setSecond('')
    })
  }
  const label = t(s.available ? 'appLockToggle' : 'appLockTogglePassword')
  const form = setting && (
    <form onSubmit={savePassword} className="slock">
      <p className="snote">{t(s.available ? 'appLockPasswordWhy' : 'appLockPasswordWhyNoTouch')}</p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="password"
          autoComplete="new-password"
          aria-label={t('appLockPasswordNew')}
          placeholder={t('appLockPasswordNew')}
          value={first}
          onChange={(e) => setFirst(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          className="sfield"
          autoFocus
        />
        <input
          type="password"
          autoComplete="new-password"
          aria-label={t('appLockPasswordRepeat')}
          placeholder={t('appLockPasswordRepeat')}
          value={second}
          onChange={(e) => setSecond(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          className="sfield"
        />
        <button type="submit" className="slink">
          {t(on ? 'appLockPasswordSave' : 'appLockTurnOn')}
        </button>
        <LinkButton
          onClick={() => {
            setSetting(false)
            setError(null)
          }}
        >
          {t('cancel')}
        </LinkButton>
      </div>
    </form>
  )
  return (
    <>
      <Row
        id="appLock"
        label={label}
        desc={t('appLockNote')}
        below={
          (form || error) && (
            <>
              {form}
              {error && <Note tone="danger">{error}</Note>}
            </>
          )
        }
      >
        <Switch
          checked={on}
          label={label}
          onChange={() => {
            setError(null)
            if (on) configure({ enabled: false })
            else setSetting((v) => !v)
          }}
        />
      </Row>
      {on && (
        <Row id="appLockAfter" sub label={t('appLockAfter')}>
          <Select
            label={t('appLockAfter')}
            value={String(s.minutes)}
            onChange={(m) => configure({ minutes: Number(m) })}
            choices={APP_LOCK_MINUTES.map((m) => ({
              value: String(m),
              label: m === 0 ? t('appLockOnlyAway') : t('appLockMinutes', { n: m })
            }))}
          />
          {!setting && (
            <LinkButton onClick={() => setSetting(true)}>
              {t(s.hasPassword ? 'appLockPasswordChange' : 'appLockPasswordSet')}
            </LinkButton>
          )}
        </Row>
      )}
    </>
  )
}

/** Settings › Privacy & security: Local only, what emails may load, encryption, the lock. */
export function PrivacyPage(): React.JSX.Element {
  const t = useT()
  return (
    <SettingsPage title={t('setPrivacy')} sub={t('setPrivacyPageSub')}>
      <Group id="localOnlyGroup" title={t('setLocalOnlyHead')}>
        <LocalOnlyRow />
      </Group>
      <Group id="emails" title={t('setEmailsHead')}>
        <EmailRows />
      </Group>
      <Group id="encryption" title={t('setEncryption')}>
        <EncryptionSection />
      </Group>
      <Group id="lock" title={t('setLockHead')}>
        <AppLockRows />
      </Group>
      <Group id="connections" expert title={t('setConnectionsHead')}>
        <Block>
          <NetworkConnections />
        </Block>
      </Group>
    </SettingsPage>
  )
}
