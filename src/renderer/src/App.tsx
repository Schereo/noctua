import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { invoke, onPush } from '@renderer/lib/ipc'
import { clearRendererDiagnostics, rendererDiagnostics } from '@renderer/lib/diagnostics'
import { foregroundPerf } from '@renderer/lib/foreground-perf'
import {
  loadStartupFrameSettings,
  railOpen,
  TEXT_SCALE,
  usePaper,
  type PaperView,
  type SettingsSection
} from '@renderer/stores/paper'
import { useAppearance } from '@renderer/theme/useAppearance'
import { PartBoundary } from '@renderer/components/ErrorBoundary'
import { ReportProblemHost } from '@renderer/components/ReportProblemDialog'
import { useReportProblem } from '@renderer/stores/report-problem'
import { reportStartupInboxUsable } from '@renderer/lib/startup-signal'
import { initDraftAutosave } from '@renderer/features/paper/draft-autosave'
import { onboardingBootDecision } from '@renderer/features/paper/onboarding-steps'
import { useUiStore } from '@renderer/stores/ui'
import { useAccounts } from '@renderer/queries/accounts'
import { useThreadInvalidation } from '@renderer/queries/threads'
import { useOutboxEchoLifecycle } from '@renderer/stores/send'
import { useTaskInvalidation } from '@renderer/queries/tasks'
import { useFollowupInvalidation } from '@renderer/queries/followups'
import { useCalendarLive } from '@renderer/queries/calendar'
import { useIpcQueryInvalidation } from '@renderer/queries/useIpcQueryInvalidation'
import { installPaperKeymap } from '@renderer/keyboard/keymap'
import { initLanguage, t, useT } from '@renderer/lib/i18n'
import { toast } from '@renderer/stores/toast'
import {
  checkForUpdatesFromMenu,
  installUpdateNotices
} from '@renderer/features/updates/update-notices'
import { TopBar } from '@renderer/components/frame/TopBar'
import { Sidebar } from '@renderer/components/frame/Sidebar'
import { CommandBar } from '@renderer/components/frame/CommandBar'
import { ListPane } from '@renderer/features/paper/ListPane'
import { PaneStrip, ResizablePane } from '@renderer/features/paper/PaneFrame'
import {
  SIDEBAR_WIDTH,
  layoutPanes,
  type PaneId,
  type PaneInput
} from '@renderer/features/paper/pane-layout'
import { EmailSheet } from '@renderer/features/paper/EmailSheet'
import { WaitingSheet } from '@renderer/features/paper/WaitingSheet'
import { TaskSheet } from '@renderer/features/paper/TaskSheet'
import { ComposeSheet } from '@renderer/features/paper/ComposeSheet'
import { OwlRail } from '@renderer/features/paper/OwlRail'
import { CalendarSheet } from '@renderer/features/calendar/CalendarSheet'
import { Onboarding } from '@renderer/features/paper/Onboarding'
import { HelpOverlay, PaperPalette } from '@renderer/components/paper/Overlays'
import { ToastHost } from '@renderer/components/paper/Toast'
import { OwlView } from '@renderer/features/owl/OwlView'
import { AddAccountDialog } from '@renderer/features/onboarding/AddAccountDialog'

const AccountsSheet = lazy(() =>
  import('@renderer/features/settings/AccountsSheet').then((m) => ({ default: m.AccountsSheet }))
)
const AppearanceSheet = lazy(() =>
  import('@renderer/features/settings/AppearanceSheet').then((m) => ({
    default: m.AppearanceSheet
  }))
)
const CalendarsSheet = lazy(() =>
  import('@renderer/features/settings/CalendarsSheet').then((m) => ({
    default: m.CalendarsSheet
  }))
)
const EncryptionSheet = lazy(() =>
  import('@renderer/features/settings/EncryptionSheet').then((m) => ({
    default: m.EncryptionSheet
  }))
)
const PrivacySheet = lazy(() =>
  import('@renderer/features/settings/PrivacySheet').then((m) => ({ default: m.PrivacySheet }))
)
const StyleSheetView = lazy(() =>
  import('@renderer/features/settings/StyleSheetView').then((m) => ({ default: m.StyleSheetView }))
)
const SigSheet = lazy(() =>
  import('@renderer/features/paper/SigSheet').then((m) => ({ default: m.SigSheet }))
)
const IntelSheet = lazy(() =>
  import('@renderer/features/settings/IntelSheet').then((m) => ({ default: m.IntelSheet }))
)
const TechSheet = lazy(() =>
  import('@renderer/features/settings/TechSheet').then((m) => ({ default: m.TechSheet }))
)

/** Window width for the automatic column split (pane-layout.ts). */
function useWindowWidth(): number {
  const [width, setWidth] = useState(() => window.innerWidth)
  useEffect(() => {
    const onResize = (): void => setWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return width
}

function PanelGate(): React.JSX.Element {
  const t = useT()
  const showList = usePaper((s) => s.showList)
  const showRail = usePaper(railOpen)
  const paneWidths = usePaper((s) => s.paneWidths)
  const pinned = usePaper((s) => s.pinnedPanes)
  const sidebarOpen = usePaper((s) => s.sidebarOpen)
  const view = usePaper((s) => s.view)
  const windowWidth = useWindowWidth()

  const panes: PaneInput[] = [
    { id: 'list', open: showList, width: paneWidths.list },
    { id: 'rail', open: showRail, width: paneWidths.rail }
  ]
  const sidebar = sidebarOpen ? SIDEBAR_WIDTH.open : SIDEBAR_WIDTH.collapsed
  const layout = layoutPanes(panes, windowWidth - sidebar, pinned)

  const pane = (
    id: PaneId,
    side: 'left' | 'right',
    label: string,
    content: React.ReactNode
  ): React.ReactNode =>
    layout[id].visible ? (
      <ResizablePane id={id} side={side} width={layout[id].width} label={label}>
        {content}
      </ResizablePane>
    ) : (
      <PaneStrip id={id} side={side} label={label} autoCollapsed={layout[id].autoCollapsed} />
    )

  return (
    <>
      {pane(
        'list',
        'left',
        t('paneList'),
        <PartBoundary resetKeys={[view]}>
          <ListPane />
        </PartBoundary>
      )}
      <CenterSheet />
      {pane(
        'rail',
        'right',
        t('classicOwl'),
        <PartBoundary>
          <OwlRail />
        </PartBoundary>
      )}
    </>
  )
}

function CenterSheet(): React.JSX.Element {
  // Scoped subscriptions: the center sheet re-renders on unrelated store
  // changes otherwise (e.g. every composer keystroke while the list is open).
  const view = usePaper((s) => s.view)
  const setSel = usePaper((s) => s.setSel)
  return (
    <div className="center-pane" data-view={view}>
      {/* A view that fails to render shows a message; another view brings it back */}
      <PartBoundary resetKeys={[view, setSel]}>
        <CenterView view={view} setSel={setSel} />
      </PartBoundary>
    </div>
  )
}

function CenterView({
  view,
  setSel
}: {
  view: PaperView
  setSel: SettingsSection
}): React.JSX.Element {
  return (
    <>
      {view === 'inbox' && (
        <div className="reading-pane">
          <CommandBar />
          <div className="reading-pane__body">
            <EmailSheet />
          </div>
        </div>
      )}
      {view === 'compose' && <ComposeSheet />}
      {view === 'waiting' && <WaitingSheet />}
      {view === 'tasks' && <TaskSheet />}
      {view === 'calendar' && <CalendarSheet />}
      {view === 'settings' && (
        <Suspense fallback={null}>
          {setSel === 'accounts' && <AccountsSheet />}
          {setSel === 'calendars' && <CalendarsSheet />}
          {setSel === 'privacy' && <PrivacySheet />}
          {setSel === 'encryption' && <EncryptionSheet />}
          {setSel === 'appearance' && <AppearanceSheet />}
          {setSel === 'style' && <StyleSheetView />}
          {setSel === 'sig' && <SigSheet />}
          {setSel === 'intel' && <IntelSheet />}
          {setSel === 'tech' && <TechSheet />}
        </Suspense>
      )}
      {view === 'chat' && <OwlView />}
    </>
  )
}

function App(): React.JSX.Element {
  const accounts = useAccounts()
  const accountIdsRef = useRef<readonly number[]>([])
  const onboarding = usePaper((s) => s.onboarding)
  const textSize = usePaper((s) => s.textSize)
  const queryClient = useQueryClient()
  useThreadInvalidation()
  useTaskInvalidation()
  useFollowupInvalidation()
  useCalendarLive()
  useIpcQueryInvalidation()
  useOutboxEchoLifecycle()
  useAppearance()

  useEffect(
    () =>
      initDraftAutosave(() => {
        void queryClient.invalidateQueries({ queryKey: ['drafts'] })
      }),
    [queryClient]
  )

  useEffect(() => {
    foregroundPerf.markReactMounted()
  }, [])

  useEffect(
    () =>
      onPush('diagnostics:request', ({ action }) => {
        if (action === 'reset') {
          clearRendererDiagnostics()
          return
        }
        void invoke('diagnostics:reportRenderer', rendererDiagnostics()).catch(() => {})
      }),
    []
  )

  useEffect(() => {
    void (async () => {
      // One batch read for language + frame prefs + onboarding flag (one IPC,
      // one store update) instead of nine separate settings:get round trips.
      const values = await loadStartupFrameSettings()
      initLanguage(values['ui.language'])
      // Show onboarding on first launch, resume it after an interruption —
      // only real pre-existing accounts (flow never ran) count as onboarded.
      if (values['noctua.onboarded'] === '1') return
      const [started, accs] = await Promise.all([
        invoke('settings:get', { key: 'noctua.onboardingStarted' }),
        invoke('accounts:list', undefined)
      ])
      const decision = onboardingBootDecision({
        onboarded: false,
        started: started.value === '1',
        accountCount: accs.accounts.length
      })
      if (decision === 'legacyMarkOnboarded') {
        void invoke('settings:set', { key: 'noctua.onboarded', value: '1' })
      } else if (decision === 'show' || decision === 'resume') {
        usePaper.getState().setOnboarding(true)
        // Onboarding replaces the inbox: it is the usable startup surface, so
        // the staged background engines start now instead of on the fallback.
        reportStartupInboxUsable('onboarding')
      }
    })()
  }, [])

  useEffect(() => {
    accountIdsRef.current = (accounts.data ?? []).map((account) => account.id)
  }, [accounts.data])

  useEffect(() => installPaperKeymap(() => accountIdsRef.current), [])

  // Update notices (available / ready to restart) as one persistent toast
  useEffect(() => installUpdateNotices(), [])

  // Dead letters of the IMAP op queue: never drop silently, report them visibly
  useEffect(
    () =>
      onPush('sync:opsDead', ({ count, reason }) => {
        const key =
          reason === 'attempts'
            ? 'opsDeadAttempts'
            : reason === 'uidvalidity'
              ? 'opsDeadUidvalidity'
              : reason === 'folder-gone'
                ? 'opsDeadFolderGone'
                : 'opsDeadNoTarget'
        toast.error(t(key, { n: count }))
      }),
    []
  )

  // Calendar: never silently drop rejected local changes (conflict, server version wins)
  useEffect(
    () =>
      onPush('calendar:conflict', ({ summary, reason }) => {
        const key =
          reason === 'conflict'
            ? 'calConflictConflict'
            : reason === 'deleted-on-server'
              ? 'calConflictGone'
              : reason === 'forbidden'
                ? 'calConflictForbidden'
                : 'calConflictAttempts'
        toast.error(t(key, { title: summary ?? '' }))
      }),
    []
  )

  // Native menu actions + notification click
  useEffect(() => {
    const offMenu = onPush('app:menuAction', ({ action }) => {
      const paper = usePaper.getState()
      const ui = useUiStore.getState()
      if (action === 'inbox') paper.setView('inbox')
      else if (action === 'waiting') paper.setView('waiting')
      else if (action === 'tasks') paper.setView('tasks')
      else if (action === 'calendar') paper.setView('calendar')
      else if (action === 'chat') paper.setView('chat')
      else if (action === 'settings') paper.setView('settings')
      else if (action === 'checkUpdates') checkForUpdatesFromMenu()
      else if (action === 'reportProblem') useReportProblem.getState().setOpen(true)
      else if (action === 'shortcuts') paper.setHelpOpen(!paper.helpOpen)
      else if (action === 'search') {
        // ⌘F: the search overlay, like / and ⌘K
        paper.setHelpOpen(false)
        paper.setPaletteOpen(true)
      } else if (action === 'addAccount') ui.setAddAccountOpen(true)
      else if (action === 'compose') paper.setView('compose')
      else {
        // Message menu: act on the open mail, like the single-key shortcuts
        if (paper.view !== 'inbox') return
        const detail = action === 'archive' ? 'file' : action
        window.dispatchEvent(new CustomEvent('paper:mail', { detail }))
      }
    })
    const offThread = onPush('app:openThread', ({ threadKey }) => {
      usePaper.getState().setView('inbox')
      usePaper.getState().setSelThreadKey(threadKey)
    })
    return () => {
      offMenu()
      offThread()
    }
  }, [])

  return (
    <div
      className="app-frame"
      data-text-size={textSize}
      style={{ ['--fs-scale' as string]: TEXT_SCALE[textSize] }}
    >
      {onboarding ? (
        <Onboarding />
      ) : (
        <>
          <TopBar />
          <div className="app-frame__body">
            <Sidebar />
            <main className="app-frame__main">
              <PanelGate />
            </main>
          </div>
        </>
      )}

      <PaperPalette />
      <HelpOverlay />
      <ToastHost />
      <AddAccountDialog />
      <ReportProblemHost />
    </div>
  )
}

export default App
