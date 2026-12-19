import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '@renderer/components/frame/Icon'
import { DictationStrip } from '@renderer/components/DictationStrip'
import { useT } from '@renderer/lib/i18n'
import { useDictation } from '@renderer/lib/useDictation'
import { useOwlNote } from '@renderer/stores/owl-note'
import { owlBarKey } from './composer-state'

/** What a composer hands its owl bar. */
export interface ComposerOwl {
  note: string
  onNoteChange: (note: string) => void
  /** Ask the owl: the note (if any) as instruction, the email text as draft. */
  onAsk: () => void
  onUndo: () => void
  onTryAgain: () => void
  /** A note the owl has not acted on yet. */
  unused: boolean
}

/** Below this bar width the label moves into the placeholder. */
const NARROW_BAR = 400

/**
 * The owl bar on top of every composer. Only the owl reads it: no key in
 * here sends the email (Enter and ⌘↵ ask the owl), and the note never goes
 * into the email. ⌘J switches between bar and email, ⌘D speaks the note.
 */
export function OwlBar({
  owl,
  written,
  variant,
  hasText,
  busy,
  onToMail,
  onError
}: {
  owl: ComposerOwl
  /** The owl wrote the text below: shows Undo and Try again. */
  written: boolean
  variant: 'new' | 'reply' | 'nudge'
  /** The email editor has text (Enter on an empty bar then polishes it). */
  hasText: boolean
  /** The composer is transcribing, writing or sending. */
  busy: boolean
  onToMail: () => void
  onError: (message: string) => void
}): React.JSX.Element {
  const t = useT()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const [narrow, setNarrow] = useState(false)
  const dictation = useDictation({
    onText: (text) => {
      const current = owl.note.trimEnd()
      owl.onNoteChange(current ? `${current} ${text}` : text)
      requestAnimationFrame(() => inputRef.current?.focus())
    },
    onError
  })
  const speaking = dictation.state !== 'idle'
  const canAsk = !busy && !speaking && (owl.note.trim().length > 0 || hasText)

  // Grow with the note, up to a few lines (then it scrolls)
  useLayoutEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.style.height = 'auto'
    input.style.height = `${input.scrollHeight}px`
  }, [owl.note, narrow])

  useEffect(() => {
    const bar = barRef.current
    if (!bar || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      setNarrow(entry.contentRect.width < NARROW_BAR)
    })
    observer.observe(bar)
    return () => observer.disconnect()
  }, [])

  // ⌘J from outside a composer focuses the bar once it is on screen
  const pendingFocus = useOwlNote((s) => s.pendingFocus)
  useEffect(() => {
    if (!pendingFocus) return
    inputRef.current?.focus()
    useOwlNote.getState().clearFocusRequest()
  }, [pendingFocus])

  const ask = (): void => {
    if (canAsk) owl.onAsk()
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    const key = owlBarKey(event.nativeEvent)
    if (!key) return
    // Esc while the owl writes: let the composer stop it
    if (key === 'leave' && busy && dictation.state === 'idle') return
    // Handled here and never passed on: the composer's ⌘↵ would send
    event.stopPropagation()
    if (key === 'newline') return
    event.preventDefault()
    if (key === 'ask') ask()
    else if (key === 'toMail') onToMail()
    else if (key === 'dictate') {
      if (dictation.state === 'listening') dictation.finish()
      else if (dictation.state === 'idle' && !busy) dictation.start()
    } else if (key === 'leave') {
      if (dictation.state !== 'idle') dictation.cancel()
      else onToMail()
    }
  }

  const wroteLabel =
    variant === 'reply' ? 'owlWroteReply' : variant === 'nudge' ? 'owlWroteNudge' : 'owlWroteEmail'

  return (
    <div className="owl-bar-wrap">
      <div
        ref={barRef}
        className="owl-bar"
        data-owl-bar
        data-written={written || undefined}
        data-narrow={narrow || undefined}
      >
        <Icon name="owl" size={18} strokeWidth={1.9} className="owl-bar__icon" />
        <div className="owl-bar__field">
          {!narrow && (
            <span className="owl-bar__label" aria-hidden="true">
              {t('owlBarLabel')}
              <kbd>⌘J</kbd>
            </span>
          )}
          <textarea
            ref={inputRef}
            className="owl-bar__input"
            rows={1}
            maxLength={4000}
            value={owl.note}
            placeholder={narrow ? t('owlBarPlaceholderNarrow') : t('owlBarPlaceholder')}
            aria-label={t('owlBarAria')}
            aria-keyshortcuts="Enter Meta+Enter Control+Enter"
            onChange={(event) => owl.onNoteChange(event.target.value)}
            onKeyDown={onKeyDown}
            spellCheck
          />
        </div>
        <button
          type="button"
          className="icon-btn owl-bar__speak"
          data-active={dictation.state === 'listening' || undefined}
          onClick={dictation.state === 'listening' ? dictation.finish : dictation.start}
          disabled={busy || dictation.state === 'transcribing'}
          aria-pressed={dictation.state === 'listening'}
          aria-label={
            dictation.state === 'listening' ? t('composerStopRecording') : t('owlBarSpeak')
          }
          title={`${dictation.state === 'listening' ? t('composerStopRecording') : t('owlBarSpeak')} (⌘D)`}
        >
          <Icon name="mic" size={16} strokeWidth={1.9} />
        </button>
        <button
          type="button"
          className="owl-bar__ask"
          onClick={ask}
          disabled={!canAsk}
          aria-label={t('owlBarAsk')}
          title={
            canAsk
              ? `${owl.note.trim() ? t('owlBarAsk') : t('owlBarAskPolish')} (↵)`
              : t('owlBarNeedsText')
          }
        >
          <Icon name="arrow" size={16} strokeWidth={2.2} />
        </button>
      </div>
      <DictationStrip
        state={dictation.state}
        seconds={dictation.seconds}
        bars={dictation.bars}
        onFinish={dictation.finish}
      />
      {written && !busy && (
        <div className="owl-bar__result" role="status">
          <Icon name="check" size={14} strokeWidth={2.4} className="owl-bar__check" />
          <span className="owl-bar__result-text">{t(wroteLabel)}</span>
          <button type="button" onClick={owl.onUndo}>
            {t('owlUndo')}
          </button>
          <button type="button" onClick={owl.onTryAgain}>
            {t('owlTryAgain')}
          </button>
        </div>
      )}
    </div>
  )
}
