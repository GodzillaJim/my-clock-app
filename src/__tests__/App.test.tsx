import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { services } from '@/services/domain';
import { FocusTimerProvider } from '@/features/timer/FocusTimerContext';
import { ToolTimersProvider } from '@/features/timer/ToolTimersContext';
import { emptyDay, emptyLifetimeStats } from '@/features/stats/stats';
import { localDate } from '@/lib/dates';

const mocks = vi.hoisted(() => ({
  settings: { focusDuration: 30 },
  welcomed: undefined as boolean | undefined,
}));

vi.mock('@/services/domain', () => ({
  services: {
    settings: {
      load: vi.fn(async () => {
        const { DEFAULT_SETTINGS: defaults } = await import('@/features/timer/types');
        return {
          version: '1.0.0',
          currentSession: null,
          dailyHistory: null,
          settings: { ...defaults, ...mocks.settings, enableSystemNotifications: false },
          lastActiveDate: '',
          welcomed: mocks.welcomed,
        };
      }),
      save: vi.fn(() => Promise.resolve()),
      finishWelcome: vi.fn(async (layout: string) => {
        const { DEFAULT_SETTINGS: defaults } = await import('@/features/timer/types');
        return { ...defaults, ...mocks.settings, layout };
      }),
    },
    plans: {
      reconcileOrphans: vi.fn(() => Promise.resolve([])),
      forDate: vi.fn(() => Promise.resolve([])),
      save: vi.fn(() => Promise.resolve()),
    },
    history: {
      today: vi.fn(async () => emptyDay(localDate(), Date.now())),
      byDate: vi.fn(() => Promise.resolve(null)),
      forPeriod: vi.fn(() => Promise.resolve([])),
    },
    stats: {
      get: vi.fn(() => Promise.resolve(emptyLifetimeStats())),
      recalculate: vi.fn(() => Promise.resolve(emptyLifetimeStats())),
    },
    sessions: { add: vi.fn(() => Promise.resolve()) },
    challenges: { list: vi.fn(() => Promise.resolve([])), onChange: vi.fn(() => () => {}) },
  },
}));
vi.mock('@/services/persistenceService', () => ({
  persistenceService: {
    savePlanSnapshot: vi.fn(),
    clearPlanSnapshot: vi.fn(),
    loadPlanSnapshot: vi.fn(() => Promise.resolve(null)),
  },
}));
vi.mock('@/services/notificationService', () => ({
  notificationService: {
    setSettings: vi.fn(),
    requestPermission: vi.fn(() => Promise.resolve(true)),
    getPermissionStatus: vi.fn(() => 'granted'),
    showNotification: vi.fn(),
    playTickSound: vi.fn(() => Promise.resolve()),
  },
}));

beforeEach(() => {
  // jsdom has no matchMedia; MUI's useMediaQuery needs it
  window.matchMedia = vi.fn().mockReturnValue({
    matches: true,
    media: '',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  });
});

afterEach(() => vi.clearAllMocks());

// The views App loads on demand, compiled (and instrumented for coverage) before the tests run:
// done during a test, it can take longer than any reasonable wait when the whole suite runs at once
beforeAll(async () => {
  await Promise.all([
    import('../components/settings/FocusSettings'),
    import('../components/history/HistoryView'),
    import('../components/layout/DashboardLayout'),
    import('../components/layout/CommandCenterLayout'),
    import('../components/ShortcutsDialog'),
    import('../components/WelcomeScreen'),
    import('../components/timer/ClimbScene'),
  ]);
}, 60000);

const renderApp = () =>
  render(
    <FocusTimerProvider>
      <ToolTimersProvider>
        <App />
      </ToolTimersProvider>
    </FocusTimerProvider>,
  );

describe('App', () => {
  it('loads saved settings and shows the idle Zen timer with the saved duration', async () => {
    renderApp();
    expect(await screen.findByRole('button', { name: 'Start focus' })).toBeInTheDocument();
    expect(await screen.findByText('30:00')).toBeInTheDocument();
    expect(screen.getByTestId('timer-status')).toHaveTextContent('Ready');
  });

  it('opens settings and history on demand, loading them when first needed', async () => {
    renderApp();
    await screen.findByRole('button', { name: 'Start focus' });

    fireEvent.keyDown(document, { key: 's', ctrlKey: true });
    // Lazy chunks: allow for a loaded machine running the suite in parallel
    expect(
      await screen.findByRole('dialog', { name: 'Settings' }, { timeout: 5000 }),
    ).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    // While the dialog closes it hides the page from assistive technology; wait until it's gone
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 5000 });

    fireEvent.keyDown(document, { key: 'h', ctrlKey: true });
    expect(
      await screen.findByRole('button', { name: 'Back' }, { timeout: 5000 }),
    ).toBeInTheDocument();
  }, 15_000);

  it('switches tools with Ctrl+number', async () => {
    renderApp();
    await screen.findByRole('button', { name: 'Start focus' });
    fireEvent.keyDown(document, { key: '3', ctrlKey: true });
    expect(await screen.findByRole('button', { name: /^start$/i })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: '1', ctrlKey: true });
    expect(await screen.findByRole('button', { name: 'Start focus' })).toBeInTheDocument();
  });

  it('shows the Zen tools as tabs, each naming its shortcut', async () => {
    renderApp();
    await screen.findByRole('button', { name: 'Start focus' });
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['Focus', 'Timer', 'Stopwatch']);
    expect(tabs.map((t) => t.getAttribute('aria-keyshortcuts'))).toEqual([
      'Control+1',
      'Control+2',
      'Control+3',
    ]);
    expect(screen.getByRole('tab', { name: 'Focus' })).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(screen.getByRole('tab', { name: 'Timer' }));
    expect(screen.getByRole('tabpanel', { name: 'Timer' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Start focus' })).toBeNull();
  });

  it('keeps a running stopwatch going while another tool is in view', async () => {
    renderApp();
    await screen.findByRole('button', { name: 'Start focus' });
    fireEvent.click(screen.getByRole('tab', { name: 'Stopwatch' }));
    fireEvent.click(screen.getByRole('button', { name: /^start$/i }));
    fireEvent.click(screen.getByRole('tab', { name: 'Focus' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Stopwatch' }));
    expect(screen.getByRole('button', { name: /^pause$/i })).toBeInTheDocument();
  });

  it('draws a session as a climb, behind the focus timer only', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: 'Start focus' }));
    const climb = await screen.findByRole('img', { name: /^The climb: 0% of the way up/ });
    expect(climb).toBeVisible();
    fireEvent.keyDown(document, { key: '2', ctrlKey: true });
    await waitFor(() => expect(climb).not.toBeVisible());
    fireEvent.keyDown(document, { key: '1', ctrlKey: true });
    await waitFor(() => expect(climb).toBeVisible());
    fireEvent.click(screen.getByRole('button', { name: 'Stop session' }));
    await waitFor(() => expect(screen.queryByTestId('climb-scene')).toBeNull());
  });

  it.each(['dashboard', 'commandCenter'])(
    'draws the climb in the %s layout too',
    async (layout) => {
      mocks.settings = { focusDuration: 30, layout } as never;
      renderApp();
      await screen.findByText('30:00');
      expect(screen.queryByTestId('climb-scene')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Start focus' }));
      const climb = await screen.findByRole('img', { name: /^The climb: 0% of the way up/ });
      expect(climb).toBeVisible();
      if (layout === 'dashboard') {
        fireEvent.keyDown(document, { key: '4', ctrlKey: true });
        await waitFor(() => expect(climb).not.toBeVisible());
      }
      mocks.settings = { focusDuration: 30 };
    },
  );

  it('leaves the climb out when the setting is off', async () => {
    mocks.settings = { focusDuration: 30, showClimb: false } as never;
    renderApp();
    await screen.findByText('30:00');
    fireEvent.click(screen.getByRole('button', { name: 'Start focus' }));
    await screen.findByRole('button', { name: 'Pause' });
    expect(screen.queryByTestId('climb-scene')).toBeNull();
    mocks.settings = { focusDuration: 30 };
  });

  it('ignores Ctrl+4 in Zen, which has no Challenges', async () => {
    renderApp();
    await screen.findByRole('button', { name: 'Start focus' });
    fireEvent.keyDown(document, { key: '4', ctrlKey: true });
    expect(screen.getByRole('button', { name: 'Start focus' })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Focus' })).toHaveAttribute('aria-selected', 'true');
  });

  it('switches Dashboard tools with Ctrl+number too', async () => {
    mocks.settings = { focusDuration: 30, layout: 'dashboard' } as never;
    renderApp();
    const timerTool = await screen.findByRole('button', { name: 'Timer' }, { timeout: 5000 });
    fireEvent.keyDown(document, { key: '2', ctrlKey: true });
    expect(timerTool).toHaveAttribute('aria-current', 'page');
    fireEvent.keyDown(document, { key: '4', ctrlKey: true });
    expect(screen.getByRole('button', { name: 'Challenges' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    mocks.settings = { focusDuration: 30 };
  });

  it('lists the keyboard shortcuts on ?, and Esc closes only that list', async () => {
    renderApp();
    await screen.findByRole('button', { name: 'Start focus' });

    fireEvent.keyDown(document, { key: 's', ctrlKey: true });
    await screen.findByRole('dialog', { name: 'Settings' }, { timeout: 5000 });
    fireEvent.keyDown(document, { key: '?', shiftKey: true });
    const list = await screen.findByRole(
      'dialog',
      { name: 'Keyboard shortcuts' },
      { timeout: 5000 },
    );
    expect(list).toHaveTextContent('Bring Focus Sessions to the front');
    expect(list).toHaveTextContent('Start, pause or resume focus');

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(
      () => expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull(),
      { timeout: 5000 },
    );
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
  }, 15_000);

  it('welcomes a first launch, then opens the layout chosen there', async () => {
    mocks.welcomed = false;
    renderApp();
    const welcome = await screen.findByRole(
      'main',
      { name: 'Welcome to Focus Sessions' },
      { timeout: 5000 },
    );
    expect(welcome).toHaveTextContent('Closing the window doesn’t stop the timer.');
    expect(screen.queryByRole('button', { name: 'Start focus' })).toBeNull();

    // No timer to drive yet: Space does nothing
    fireEvent.keyDown(document, { key: ' ' });
    expect(screen.queryByTestId('timer-status')).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: /^Dashboard/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Get started' }));
    expect(
      await screen.findByRole('navigation', { name: 'Tools' }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(services.settings.finishWelcome).toHaveBeenCalledWith('dashboard');
    expect(screen.queryByRole('main', { name: 'Welcome to Focus Sessions' })).toBeNull();
    mocks.welcomed = undefined;
  }, 15_000);

  it('renders the saved layout', async () => {
    mocks.settings = { focusDuration: 30, layout: 'commandCenter' } as never;
    renderApp();
    expect(await screen.findByRole('heading', { name: 'Your next session' })).toBeInTheDocument();
    // The plan previews the chosen length, and today is told in words
    expect(screen.getByText('30 min: 1 focus block.')).toBeInTheDocument();
    expect(await screen.findByText('Nothing yet today.')).toBeInTheDocument();
    expect(screen.getByText('Your sessions today will be listed here.')).toBeInTheDocument();
    mocks.settings = { focusDuration: 30 };
  });
});
