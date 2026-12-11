import { useEffect, useId, useRef, useState } from 'react'
import {
  conferenceProvider,
  hostOfAddress,
  httpsAddress,
  jitsiMeetingUrl,
  PROVIDER_NAMES,
  type MeetingRoom
} from '@shared/conference'
import { useT } from '@renderer/lib/i18n'
import { toast } from '@renderer/stores/toast'
import { Icon } from './Icons'
import type { Translate } from './preview-text'

// "Add video call" under the Location field: paste a link, pick a personal
// room, or make a Jitsi meeting when a server is set. Nothing is fetched or
// opened here; the address is only checked and stored.

/** "Zoom meeting", "Jitsi meeting", or "Video call" for a host we do not know. */
function callLabel(url: string, ownHosts: readonly string[], t: Translate): string {
  const provider = conferenceProvider(url, ownHosts)
  const name = provider ? PROVIDER_NAMES[provider] : null
  return name ? t('ivCallMeeting', { provider: name }) : t('ivCallGeneric')
}

function PasteBox({
  initial,
  ownHosts,
  onAdd,
  onCancel
}: {
  initial: string
  ownHosts: readonly string[]
  onAdd: (url: string) => void
  onCancel: () => void
}): React.JSX.Element {
  const t = useT()
  const inputId = useId()
  const lineId = useId()
  const [text, setText] = useState(initial)
  const [touched, setTouched] = useState(false)
  const value = text.trim()
  const url = httpsAddress(value)
  const provider = url ? conferenceProvider(url, ownHosts) : null
  const providerName = provider ? PROVIDER_NAMES[provider] : null
  const looksLikeUrl = /^[a-z][a-z0-9+.-]*:/i.test(value) || /^[^\s/]+\.[^\s/]+/.test(value)
  const error = value === '' || url ? null : looksLikeUrl ? t('ivCallHttpsOnly') : t('ivCallNotUrl')
  const showError = error !== null && touched
  const submit = (): void => {
    setTouched(true)
    if (url) onAdd(url)
  }
  return (
    <div className="iv-call-box" data-error={showError}>
      <label htmlFor={inputId} className="iv-field-label">
        {t('ivCallAddress')}
      </label>
      <input
        id={inputId}
        autoFocus
        type="text"
        inputMode="url"
        className="paper-input"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        maxLength={2000}
        aria-invalid={showError}
        aria-describedby={lineId}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => setTouched(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            // Enter adds the link; it must not save the event
            e.preventDefault()
            e.stopPropagation()
            submit()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            onCancel()
          }
        }}
      />
      <div id={lineId} className="iv-call-line" role={showError ? 'alert' : undefined}>
        {showError ? (
          error
        ) : url && providerName ? (
          <>
            <Icon name="check" /> {t('ivCallRecognised', { provider: providerName })}
          </>
        ) : null}
      </div>
      <div className="iv-prompt-actions">
        <button type="button" className="cal-scope-btn" disabled={!url} onClick={submit}>
          {t('ivCallAddLink')}
        </button>
        <button type="button" className="text-btn" onClick={onCancel}>
          {t('cancel')}
        </button>
      </div>
    </div>
  )
}

interface MenuItem {
  key: string
  title: string
  sub: string
  run: () => void
}

export function VideoCallField({
  value,
  onChange,
  hasRoom,
  rooms,
  jitsiServer,
  disabled,
  onSettings
}: {
  /** The event's video call address, '' for none */
  value: string
  onChange: (url: string) => void
  /** The Location field holds a room, so the order guests see is explained */
  hasRoom: boolean
  rooms: readonly MeetingRoom[]
  /** https address of the Jitsi server from the settings, null when none is set */
  jitsiServer: string | null
  disabled: boolean
  onSettings: () => void
}): React.JSX.Element {
  const t = useT()
  const [mode, setMode] = useState<'closed' | 'menu' | 'paste'>('closed')
  const [active, setActive] = useState(0)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const ownHosts = [...rooms.map((r) => hostOfAddress(r.url)), hostOfAddress(jitsiServer)].filter(
    (h): h is string => h !== null
  )

  const pick = (url: string): void => {
    onChange(url)
    setMode('closed')
  }
  const items: MenuItem[] = [
    {
      key: 'paste',
      title: t('ivCallPaste'),
      sub: t('ivCallPasteSub'),
      run: () => setMode('paste')
    },
    ...rooms.map((room, i) => ({
      key: `room-${i}`,
      title: room.name,
      sub: room.url,
      run: () => pick(room.url)
    })),
    ...(jitsiServer
      ? [
          {
            key: 'jitsi',
            title: t('ivCallJitsi'),
            sub: t('ivCallJitsiSub', { server: hostOfAddress(jitsiServer) ?? jitsiServer }),
            run: () => {
              // 144 random bits, drawn on this computer
              const url = jitsiMeetingUrl(jitsiServer, crypto.getRandomValues(new Uint8Array(18)))
              if (url) pick(url)
            }
          }
        ]
      : [])
  ]
  const onlyPaste = items.length === 1

  useEffect(() => {
    if (mode !== 'menu') return
    menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]')[active]?.focus()
  }, [mode, active])

  const closeMenu = (): void => {
    setMode('closed')
    buttonRef.current?.focus()
  }

  if (value && mode !== 'paste') {
    return (
      <div className="iv-call-row" data-testid="video-call-row">
        <div className="iv-call-head">
          <Icon name="camera" />
          <span>{callLabel(value, ownHosts, t)}</span>
        </div>
        <div className="iv-call-url">{value}</div>
        {!disabled && (
          <div className="iv-call-actions">
            <button
              type="button"
              className="iv-link"
              onClick={() => {
                void navigator.clipboard.writeText(value).then(() => toast.info(t('ivCallCopied')))
              }}
            >
              {t('ivCallCopy')}
            </button>
            <button type="button" className="iv-link" onClick={() => setMode('paste')}>
              {t('ivCallChange')}
            </button>
            <button type="button" className="iv-link" onClick={() => onChange('')}>
              {t('ivCallRemove')}
            </button>
          </div>
        )}
        {hasRoom && <div className="iv-help">{t('ivCallRoomFirst')}</div>}
      </div>
    )
  }

  if (mode === 'paste') {
    return (
      <PasteBox
        initial={value}
        ownHosts={ownHosts}
        onAdd={pick}
        onCancel={() => setMode('closed')}
      />
    )
  }

  return (
    <div className="iv-call">
      <button
        ref={buttonRef}
        type="button"
        className="iv-call-add"
        disabled={disabled}
        aria-haspopup={onlyPaste ? undefined : 'menu'}
        aria-expanded={onlyPaste ? undefined : mode === 'menu'}
        onClick={() => {
          if (onlyPaste) setMode('paste')
          else {
            setActive(0)
            setMode(mode === 'menu' ? 'closed' : 'menu')
          }
        }}
      >
        <Icon name="camera" />
        <span>{t('ivCallAdd')}</span>
        {!onlyPaste && <Icon name="chevron" />}
      </button>
      {mode === 'menu' && (
        <div
          ref={menuRef}
          className="iv-menu"
          role="menu"
          aria-label={t('ivCallAdd')}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((i) => (i + 1) % items.length)
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((i) => (i - 1 + items.length) % items.length)
            } else if (e.key === 'Home') {
              e.preventDefault()
              setActive(0)
            } else if (e.key === 'End') {
              e.preventDefault()
              setActive(items.length - 1)
            } else if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              closeMenu()
            } else if (e.key === 'Tab') {
              setMode('closed')
            }
          }}
        >
          {items.map((item, i) => (
            <div key={item.key}>
              {item.key === 'room-0' && (
                <div className="iv-menu-group" role="presentation">
                  {t('ivCallRooms')}
                </div>
              )}
              <button
                type="button"
                role="menuitem"
                tabIndex={i === active ? 0 : -1}
                className="iv-menu-item"
                onMouseEnter={() => setActive(i)}
                onClick={item.run}
              >
                <span className="iv-menu-title">{item.title}</span>
                <span className="iv-menu-sub">{item.sub}</span>
              </button>
            </div>
          ))}
          <div className="iv-menu-foot">
            <button
              type="button"
              className="iv-link"
              onClick={() => {
                setMode('closed')
                onSettings()
              }}
            >
              {t('ivCallSettings')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
