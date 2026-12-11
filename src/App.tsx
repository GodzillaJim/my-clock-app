import React, { lazy, Suspense, useState, useEffect, useMemo, useRef } from 'react';
import {
  Box,
  CssBaseline,
  GlobalStyles,
  IconButton,
  ThemeProvider,
  Tooltip,
  useMediaQuery,
} from '@mui/material';
import { History, Settings } from '@mui/icons-material';
import { buildAppTheme } from './theme/buildAppTheme';
import {
  cssVariables,
  motion,
  motionKeyframes,
  fullHeight,
  radius,
  titleBarHeight,
} from './theme/tokens';
import { ZenFocusTimer } from './components/timer/ZenFocusTimer';
import { ZenCountdownTimer } from './components/timer/ZenCountdownTimer';
import { ZenStopwatch } from './components/timer/ZenStopwatch';
import { ToolSwitcher, toolPanelId, toolTabId } from './components/timer/ToolSwitcher';
import { REVEAL, revealStyles } from './components/timer/ControlRow';
import { ZEN_TOOL_COUNT, toolForShortcut } from './features/timer/tools';
import { isShortcutsKey } from './features/shortcuts';
import { isTextEntry } from './features/isTextEntry';
import { AppSettings, DEFAULT_SETTINGS, SessionPlan } from './features/timer/types';
import { services } from '@/services/domain';
import { notificationService } from './services/notificationService';
import { useRecovery } from './features/timer/hooks/useRecovery';
import { RecoveryBanner } from './components/timer/RecoveryBanner';
import { UpdateNotice } from './components/UpdateNotice';
import { TitleBar, useWindowControlsOverlay } from './components/TitleBar';
import { useUpdateStatus } from './features/updates/useUpdateStatus';
import { useFocusTimerContext } from './features/timer/FocusTimerContext';
import { isTimerSpace } from './features/timer/isTimerSpace';
import type { TimerCommand } from './features/timer/commands';
import { reportProblem } from './services/reportProblem';
import { createLogger } from '@/services/logger';

const log = createLogger('App');

// Loaded on first use, keeping them out of the startup bundle: most launches only show
// the Zen timer (budget: docs/performance.md)
const DashboardLayout = lazy(() =>
  import('./components/layout/DashboardLayout').then((m) => ({ default: m.DashboardLayout })),
);
const CommandCenterLayout = lazy(() =>
  import('./components/layout/CommandCenterLayout').then((m) => ({
    default: m.CommandCenterLayout,
  })),
);
const HistoryView = lazy(() =>
  import('./components/history/HistoryView').then((m) => ({ default: m.HistoryView })),
);
const ClimbScene = lazy(() =>
  import('./components/timer/ClimbScene').then((m) => ({ default: m.ClimbScene })),
);
const ShortcutsDialog = lazy(() =>
  import('./components/ShortcutsDialog').then((m) => ({ default: m.ShortcutsDialog })),
);
const WelcomeScreen = lazy(() =>
  import('./components/WelcomeScreen').then((m) => ({ default: m.WelcomeScreen })),
);
const FocusSettings = lazy(() =>
  import('./components/settings/FocusSettings').then((m) => ({ default: m.FocusSettings })),
);

const App: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  // The saved state decides the first screen: a welcome on first launch, else the saved layout
  const [loaded, setLoaded] = useState(false);
  const [welcoming, setWelcoming] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Settings mounts on first open and then stays, so its closing animation still plays
  const [settingsMounted, setSettingsMounted] = useState(false);
  if (settingsOpen && !settingsMounted) setSettingsMounted(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [shortcutsMounted, setShortcutsMounted] = useState(false);
  if (shortcutsOpen && !shortcutsMounted) setShortcutsMounted(true);
  const [currentTool, setCurrentTool] = useState(0);
  // Zen's corner controls recede while the tool in view runs
  const [countdownRunning, setCountdownRunning] = useState(false);
  const [stopwatchRunning, setStopwatchRunning] = useState(false);
  const { recoveryInfo, dismiss: dismissRecovery, resume: resumeRecovery } = useRecovery();
  const timer = useFocusTimerContext();
  const updateStatus = useUpdateStatus();
  // In the desktop app the window has no native title bar: the app draws a strip instead
  const ownTitleBar = useWindowControlsOverlay();

  // Latest values for the listeners registered once on mount
  const latest = useRef({ settings, currentTool, historyOpen, shortcutsOpen, welcoming });
  latest.current = { settings, currentTool, historyOpen, shortcutsOpen, welcoming };

  // A block that ends waits for Start when the setting asks for it, from the next block on
  const { setPauseBetweenBlocks } = timer.actions;
  useEffect(
    () => setPauseBetweenBlocks(settings.pauseBetweenBlocks),
    [settings.pauseBetweenBlocks, setPauseBetweenBlocks],
  );

  // The next session's length follows the setting until the user picks a preset
  const { phase, setPlannedMinutes } = timer;
  useEffect(() => {
    if (phase === 'idle') setPlannedMinutes(settings.focusDuration);
    // Only when the setting changes, not on every phase change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.focusDuration]);

  const resumeInterruptedPlan = (plan: SessionPlan) => {
    timer.actions.resumePlan(plan);
    setCurrentTool(0); // Switch to focus timer
  };

  const handleResume = () => {
    const plan = resumeRecovery();
    if (plan) resumeInterruptedPlan(plan);
  };

  // Resume an interrupted plan chosen from the History view.
  const handleResumePlan = (plan: SessionPlan) => {
    resumeInterruptedPlan(plan);
    setHistoryOpen(false);
  };

  /** A command from the tray, taskbar, jump list, a notification or the global shortcut. */
  const runOutsideCommand = (command: TimerCommand) => {
    if (command === 'start-focus' || command === 'start-break') {
      // Starting from outside the window skips the rest of the welcome
      if (latest.current.welcoming) void finishWelcome(latest.current.settings.layout);
      // The focus timer comes into view, so the window shows what just started
      setCurrentTool(0);
    }
    timer.runCommand(command, latest.current.settings);
  };

  useEffect(() => {
    initializeApp();
    document.addEventListener('keydown', handleKeyDown);
    const unsubscribeFromTray = subscribeToTray();

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      unsubscribeFromTray();
    };
    // Mount-only: one-time init and listener registration. The handlers use only state setters,
    // the stable timer callbacks, and `latest` for current values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follows the system colour scheme live when the theme setting is "system"
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  // Windows' "Animation effects" off: nothing in the app moves
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const theme = useMemo(
    () => buildAppTheme({ theme: settings.theme }, prefersDark, reducedMotion),
    [settings.theme, prefersDark, reducedMotion],
  );

  const initializeApp = async () => {
    try {
      // Finalize any plans left `active` by an abrupt shutdown so they don't
      // linger as ghosts in history and remain resumable.
      await services.plans.reconcileOrphans();
      const appState = await services.settings.load();
      setSettings(appState.settings);
      setWelcoming(appState.welcomed === false);
      notificationService.setSettings(appState.settings);

      if (appState.settings.enableSystemNotifications) {
        await notificationService.requestPermission();
      }
    } catch (error) {
      log.error('Failed to initialize app:', error);
    } finally {
      setLoaded(true);
    }
    // Launched from a jump-list task: run it now that the settings are in
    try {
      const command = await window.electronAPI?.takeLaunchCommand?.();
      if (command) runOutsideCommand(command);
    } catch (error) {
      log.error('Failed to read the launch command:', error);
    }
  };

  const finishWelcome = async (layout: AppSettings['layout']) => {
    try {
      handleSettingsChange(await services.settings.finishWelcome(layout));
    } catch (error) {
      // Not saved: the welcome shows again next launch, which is the safe way round
      log.error('Failed to save the welcome:', error);
      handleSettingsChange({ ...settings, layout });
    }
    setWelcoming(false);
  };

  const handleSettingsChange = (newSettings: AppSettings) => {
    // Challenges is a Dashboard tool; the other layouts fall back to Focus
    if (newSettings.layout !== 'dashboard' && currentTool >= ZEN_TOOL_COUNT) setCurrentTool(0);
    setSettings(newSettings);
    notificationService.setSettings(newSettings);
  };

  /** Listens for tray, taskbar and notification actions; returns a function that stops listening. */
  const subscribeToTray = (): (() => void) => {
    const api = window.electronAPI;
    if (!api) return () => {};
    const unsubscribers = [
      api.onTimerCommand(runOutsideCommand),
      api.onTrayOpenSettings(() => setSettingsOpen(true)),
      api.onTrayOpenHistory(() => setHistoryOpen(true)),
    ];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    // Typing in a field is never a shortcut; a focused checkbox or switch doesn't block them
    if (isTextEntry(event.target)) return;

    // Registered once on mount: read state through `latest`, never directly (it would be stale).
    if (isTimerSpace(event, latest.current.currentTool, latest.current.historyOpen)) {
      event.preventDefault();
      timer.toggle(latest.current.settings);
      return;
    }

    if (isShortcutsKey(event)) {
      event.preventDefault();
      setShortcutsOpen(true);
      return;
    }

    // The welcome has no timer to drive; only the shortcuts list (which it mentions) opens
    if (latest.current.welcoming) return;

    const tool = toolForShortcut(event);
    if (tool !== null) {
      event.preventDefault();
      // Challenges (Ctrl+4) is only in the Dashboard; elsewhere the key does nothing
      if (tool < ZEN_TOOL_COUNT || latest.current.settings.layout === 'dashboard') {
        setCurrentTool(tool);
      }
      return;
    }

    switch (event.key.toLowerCase()) {
      case 'escape':
        // Esc closes the top layer only: the shortcuts list can sit over Settings or History
        if (latest.current.shortcutsOpen) {
          setShortcutsOpen(false);
          break;
        }
        setSettingsOpen(false);
        setHistoryOpen(false);
        break;
      case 's':
        if (event.ctrlKey || event.metaKey) {
          event.preventDefault();
          setSettingsOpen(true);
        }
        break;
      case 'h':
        if (event.ctrlKey || event.metaKey) {
          event.preventDefault();
          setHistoryOpen(true);
        }
        break;
      default:
        break;
    }
  };

  const showLayout = loaded && !welcoming;
  // A session, running, paused or just ended; a break on its own has nothing to climb
  const climb = settings.showClimb && !timer.isBreakOnly ? timer.plan : null;

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {/* The active scheme as --fs-* variables, for CSS and DOM outside the theme */}
      <GlobalStyles
        styles={{
          ':root': {
            ...cssVariables(theme.tokens),
            '--fs-titlebar-height': ownTitleBar ? `${titleBarHeight}px` : '0px',
          },
          ...motionKeyframes,
        }}
      />
      {ownTitleBar && <TitleBar theme={settings.theme} />}
      <Box
        sx={{
          minHeight: fullHeight,
          // The title strip is fixed above; everything else starts below it
          pt: 'var(--fs-titlebar-height)',
          backgroundColor: 'background.default',
        }}
      >
        {/* Recovery banner for interrupted sessions */}
        {recoveryInfo && (
          <RecoveryBanner
            recovery={recoveryInfo}
            onDismiss={dismissRecovery}
            onResume={handleResume}
          />
        )}
        {/* A downloaded update, offered between sessions */}
        {showLayout && <UpdateNotice status={updateStatus} inSession={timer.hasSession} />}

        <Suspense fallback={null}>
          {welcoming && <WelcomeScreen settings={settings} onDone={finishWelcome} />}

          {/* The saved layout; it fades in on launch, after the welcome and on a change */}
          {showLayout && (
            <Box key={settings.layout} sx={{ animation: motion.enter }}>
              {settings.layout === 'commandCenter' && (
                <CommandCenterLayout
                  settings={settings}
                  onOpenSettings={() => setSettingsOpen(true)}
                  onOpenHistory={() => setHistoryOpen(true)}
                />
              )}

              {settings.layout === 'dashboard' && (
                <DashboardLayout
                  settings={settings}
                  onOpenSettings={() => setSettingsOpen(true)}
                  onOpenHistory={() => setHistoryOpen(true)}
                  onReportProblem={reportProblem}
                  onShowShortcuts={() => setShortcutsOpen(true)}
                  currentTool={currentTool}
                  onToolChange={setCurrentTool}
                />
              )}

              {settings.layout === 'zen' && (
                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: fullHeight,
                    p: 4,
                    pb: 10,
                    position: 'relative',
                    // The climb sits behind everything here, but above the page
                    isolation: 'isolate',
                    ...revealStyles(
                      [timer.isRunning, countdownRunning, stopwatchRunning][currentTool] ?? false,
                    ),
                  }}
                >
                  {climb && (
                    <Suspense fallback={null}>
                      <ClimbScene
                        plan={climb}
                        segmentIndex={timer.segmentIndex}
                        progress={timer.progress}
                        isRunning={timer.isRunning}
                        isComplete={timer.isComplete}
                        isStopped={timer.isStopped}
                        hidden={currentTool !== 0}
                      />
                    </Suspense>
                  )}

                  {/* Below any recovery banner, which floats over the top centre */}
                  <Box
                    className={REVEAL}
                    sx={{ position: 'absolute', top: 16, right: 16, display: 'flex', gap: 0.5 }}
                  >
                    <Tooltip title="History (Ctrl+H)">
                      <IconButton
                        aria-label="History"
                        aria-keyshortcuts="Control+H"
                        onClick={() => setHistoryOpen(true)}
                        size="small"
                        sx={{ color: 'text.secondary' }}
                      >
                        <History fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Settings (Ctrl+S)">
                      <IconButton
                        aria-label="Settings"
                        aria-keyshortcuts="Control+S"
                        onClick={() => setSettingsOpen(true)}
                        size="small"
                        sx={{ color: 'text.secondary' }}
                      >
                        <Settings fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Box>

                  {/* The timers stay mounted while hidden, so a running countdown or stopwatch
                  keeps going when you look at another tool */}
                  {[
                    <ZenFocusTimer key="focus" settings={settings} />,
                    <ZenCountdownTimer
                      key="timer"
                      timeFormat={settings.timeFormat}
                      showEndTime={settings.showSessionEndTime}
                      onRunningStateChange={setCountdownRunning}
                    />,
                    <ZenStopwatch key="stopwatch" onRunningStateChange={setStopwatchRunning} />,
                  ].map((view, tool) => (
                    <Box
                      key={tool}
                      role="tabpanel"
                      id={toolPanelId(tool)}
                      aria-labelledby={toolTabId(tool)}
                      hidden={currentTool !== tool}
                      sx={{ animation: motion.swap }}
                    >
                      {view}
                    </Box>
                  ))}

                  <Box
                    className={REVEAL}
                    sx={{
                      position: 'absolute',
                      bottom: 24,
                      left: '50%',
                      transform: 'translateX(-50%)',
                      // Over the mountain it needs a surface of its own to stay readable
                      ...(climb &&
                        currentTool === 0 && {
                          px: 1,
                          borderRadius: `${radius.md}px`,
                          backgroundColor: (t) => t.tokens.surface.raised,
                          boxShadow: (t) => t.tokens.shadow.card,
                        }),
                    }}
                  >
                    <ToolSwitcher value={currentTool} onChange={setCurrentTool} />
                  </Box>
                </Box>
              )}
            </Box>
          )}

          {historyOpen && (
            <HistoryView
              settings={settings}
              onClose={() => setHistoryOpen(false)}
              onResumePlan={handleResumePlan}
            />
          )}

          {settingsMounted && (
            <FocusSettings
              open={settingsOpen}
              onClose={() => setSettingsOpen(false)}
              settings={settings}
              onSettingsChange={handleSettingsChange}
              onShowShortcuts={() => setShortcutsOpen(true)}
            />
          )}

          {shortcutsMounted && (
            <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
          )}
        </Suspense>
      </Box>
    </ThemeProvider>
  );
};

export default App;
