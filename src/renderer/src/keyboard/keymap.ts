import { useReportProblem } from '@renderer/stores/report-problem'
import { usePaper } from '@renderer/stores/paper'
import { useComposer } from '@renderer/stores/composer'
import { useUiStore } from '@renderer/stores/ui'
import { useOwl } from '@renderer/stores/owl'
import { useToast } from '@renderer/stores/toast'
import { accountFilterForHotkey } from './account-hotkeys'
import { calendarKeyAction } from '@renderer/features/calendar/keys'
import { MAIL_KEYS, isCharacterKey } from './shortcuts'

// Letterpress keymap — direct port of the behavior spec (Component.onKey in the
// handoff prototype): contextual Enter precedence and Esc cascade.
// (The former g sequence was removed without replacement in 0.49.)

function dispatch(
  scope: 'mail' | 'waiting' | 'task' | 'owl' | 'compose' | 'calendar',
  action: string
): void {
  window.dispatchEvent(new CustomEvent(`paper:${scope}`, { detail: action }))
}

export function installPaperKeymap(accountIds: () => readonly number[]): () => void {
  const onKey = (e: KeyboardEvent): void => {
    const paper = usePaper.getState()
    const { comp } = useComposer.getState()
    const ui = useUiStore.getState()
    const target = e.target as HTMLElement | null
    const tag = target?.tagName ?? ''
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || !!target?.isContentEditable
    const withinComposer = !!target?.closest('.mail-composer')
    // Nothing typed in the owl bar may send: the bar handles its own keys,
    // and this is the backstop should one ever bubble up.
    if (target?.closest('[data-owl-bar]') && e.key === 'Enter') return

    // Cmd combos (also run via the native menu; here for fullscreen & co.)
    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault()
      paper.setPaletteOpen(!paper.paletteOpen)
      paper.setHelpOpen(false)
      return
    }
    // ⌘Z belongs ONLY to the visible undo-send countdown; while typing it
    // stays the native undo of the focused field.
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && (e.key === 'z' || e.key === 'Z')) {
      const current = useToast.getState().current
      if (!typing && current?.kind === 'countdown' && current.action) {
        e.preventDefault()
        useToast.getState().runAction(current.id)
      }
      return
    }
    if ((e.metaKey || e.ctrlKey) && ['1', '2', '3', '4'].includes(e.key)) {
      e.preventDefault()
      paper.setView(
        e.key === '1' ? 'inbox' : e.key === '2' ? 'waiting' : e.key === '3' ? 'tasks' : 'calendar'
      )
      return
    }
    // ⌘F = search: the search overlay, like / and ⌘K (also runs via the
    // native menu; here for the case without an app menu).
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && (e.key === 'f' || e.key === 'F')) {
      e.preventDefault()
      paper.setHelpOpen(false)
      paper.setPaletteOpen(true)
      return
    }
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && (e.key === 'd' || e.key === 'D')) {
      if (paper.view === 'inbox' && paper.mbox === 'inbox') {
        e.preventDefault()
        dispatch('mail', 'dictate')
        return
      }
      // Nudge composer: dictation in the Waiting view too
      if (paper.view === 'waiting') {
        e.preventDefault()
        dispatch('waiting', 'dictate')
        return
      }
    }
    // ⌘J outside a composer: to the owl bar (inside, the composer handles it)
    if ((e.metaKey || e.ctrlKey) && (e.key === 'j' || e.key === 'J')) {
      if (paper.view === 'inbox' && paper.mbox === 'inbox') {
        e.preventDefault()
        dispatch('mail', 'owlBar')
        return
      }
      if (paper.view === 'waiting') {
        e.preventDefault()
        dispatch('waiting', 'owlBar')
        return
      }
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      if (paper.view === 'inbox' && paper.mbox === 'inbox') {
        e.preventDefault()
        dispatch('mail', 'enter')
        return
      }
      // Sending a nudge deliberately requires ⌘↵ — an unfocused Enter must
      // not trigger a real mail.
      if (paper.view === 'waiting') {
        e.preventDefault()
        dispatch('waiting', 'enter')
        return
      }
    }
    // Text size: ⌘+ / ⌘= larger, ⌘− smaller, ⌘0 default (type tokens only, layout stays)
    if ((e.metaKey || e.ctrlKey) && !e.altKey && ['+', '=', '-', '0'].includes(e.key)) {
      e.preventDefault()
      paper.stepTextSize(e.key === '-' ? -1 : e.key === '0' ? 0 : 1)
      return
    }
    if ((e.metaKey || e.ctrlKey) && e.key === ',') {
      e.preventDefault()
      paper.setView('settings')
      return
    }

    if (e.key === 'Escape') {
      if (paper.paletteOpen) {
        paper.setPaletteOpen(false)
        return
      }
      if (paper.helpOpen) {
        paper.setHelpOpen(false)
        return
      }
      // Category override closes first (the overlay itself also listens for Esc)
      if (ui.overrideMenuOpen) {
        ui.setOverrideMenuOpen(false)
        return
      }
      // Esc cascade of the Owl view: first clear the search field, then as usual.
      // (With the field focused, its handler takes over and stops the event.)
      if (paper.view === 'chat' && useOwl.getState().query) {
        useOwl.getState().setQuery('')
        return
      }
      // Calendar: Esc closes in order delete dialog, quick create, editor, selection
      if (paper.view === 'calendar') {
        dispatch('calendar', 'escape')
        return
      }
      // Compose view: Esc files the draft and returns to the inbox
      // (Design 3a). Menus/dropdowns stop the event themselves beforehand.
      if (paper.view === 'compose') {
        dispatch('compose', 'escape')
        return
      }
      // Settings: Esc (outside a field and any dialog) goes back to the mail
      if (paper.view === 'settings') {
        if (!typing && !ui.addAccountOpen && !useReportProblem.getState().open) {
          paper.setView('inbox')
        }
        return
      }
      // Waiting view: Esc aborts a running nudge dictation or rephrasing
      if (paper.view === 'waiting') {
        dispatch('waiting', 'escape')
        return
      }
      if (comp.mode !== 'idle') {
        dispatch('mail', 'escape')
        return
      }
      // Esc outside the editor with an empty reply open: close it (C2). The
      // first Esc inside the editor only blurs it (MailComposerSurface).
      if (paper.view === 'inbox' && !typing && comp.threadKey !== null && !comp.text.trim()) {
        dispatch('mail', 'escape')
      }
      return
    }

    if (typing) return
    if (paper.paletteOpen || paper.helpOpen || paper.onboarding) return
    // An open override menu owns 1–7/0, ↑↓ and ↵ itself (tinykeys in the overlay) —
    // otherwise the digits would also toggle the account filter.
    if (ui.overrideMenuOpen) return

    if (e.metaKey || e.ctrlKey || e.altKey) return
    const k = e.key
    const view = paper.view
    // Setting keyboard.singleKeys off (WCAG 2.1.4): character keys are plain
    // typing, never commands. Esc, Enter and the arrow keys keep working.
    if (!paper.singleKeys && isCharacterKey(k)) return

    // Calendar keys (d/w/m, t, j/k, ←/→, n, ↵, e, ⌫): only in the calendar view and not
    // from within the editor/dialog — there Enter/Backspace belong to the controls.
    if (view === 'calendar' && !e.shiftKey && !target?.closest('[data-cal-modal]')) {
      const action = calendarKeyAction(k)
      // Enter on a focused button triggers its own click (event block, sidebar)
      if (action && !(k === 'Enter' && tag === 'BUTTON')) {
        e.preventDefault()
        // Don't trigger new event/open/delete multiple times via key repeat
        if (e.repeat && (action === 'new' || action === 'open' || action === 'delete')) return
        dispatch('calendar', action)
        return
      }
    }

    const accountFilter =
      view === 'inbox' && !withinComposer && !e.shiftKey
        ? accountFilterForHotkey(k, accountIds())
        : undefined
    if (accountFilter !== undefined) {
      e.preventDefault()
      if (!e.repeat && accountFilter !== paper.filter) paper.setFilter(accountFilter)
      return
    }

    if (k === '?') {
      paper.setHelpOpen(!paper.helpOpen)
      return
    }
    if (k === 'j' || k === 'k' || k === 'ArrowDown' || k === 'ArrowUp') {
      // Settings is one scrolling page: the arrows scroll it, j/k switch pages
      if (view === 'settings' && k.startsWith('Arrow')) return
      e.preventDefault()
      const dir = k === 'j' || k === 'ArrowDown' ? 1 : -1
      window.dispatchEvent(new CustomEvent('paper:move', { detail: dir }))
      return
    }
    const mailKey = MAIL_KEYS[k]
    if (mailKey) {
      if (mailKey.inboxView && view !== 'inbox') return
      if (mailKey.inboxOnly && paper.mbox !== 'inbox') return
      if (mailKey.once) {
        // Destructive (delete): never repeat while held, no browser back on ⌫
        e.preventDefault()
        if (e.repeat) return
      }
      dispatch('mail', mailKey.action)
      return
    }
    if (k === 'Enter') {
      if (view === 'chat') {
        dispatch('owl', 'enter')
        return
      }
      if (comp.mode === 'listening') {
        dispatch('mail', 'enter')
      }
      return
    }
    if (k === 'n') {
      // Ask the owl: a new question, from anywhere
      if (view !== 'chat') paper.setView('chat')
      dispatch('owl', 'new')
      useOwl.getState().newQuestion()
      useOwl.getState().requestFocus()
      return
    }
    if (k === 'i') {
      // 5c: "Needs you" — session filter on rank 4+
      if (view === 'inbox') paper.toggleInboxFilter('needsYou')
      return
    }
    if (k === 'd') {
      if (view === 'waiting') dispatch('waiting', 'drop')
      return
    }
    if (k === 'o') {
      if (view === 'tasks') dispatch('task', 'openSource')
      return
    }
    if (k === '/') {
      // The search overlay: mail, the owl and commands in one place (like ⌘K)
      e.preventDefault()
      paper.setHelpOpen(false)
      paper.setPaletteOpen(true)
      return
    }
    if (k === ' ') {
      if (view === 'tasks') {
        e.preventDefault()
        if (e.repeat) return
        dispatch('task', 'toggle')
      }
      return
    }
  }

  window.addEventListener('keydown', onKey)
  return () => {
    window.removeEventListener('keydown', onKey)
  }
}
