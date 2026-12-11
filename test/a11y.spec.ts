import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { type ElectronApplication, type Page, _electron as electron } from 'playwright';
import type { ElectronAPI } from '../electron/ipc/contract';
import { addDays, localDate } from '../src/lib/dates';
import { createChallengeDays, type Challenge } from '../src/features/timer/types';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createRequire } from 'node:module';
import type { RunOptions } from 'axe-core';

/**
 * WCAG 2.1 AA, checked by axe-core on every main screen, in light and dark.
 * axe can't judge everything (whether a label makes sense, reading order);
 * docs/accessibility.md lists what is checked by hand.
 */

const root = path.join(__dirname, '..');
/**
 * axe-core's script, read from the package rather than imported: imported in
 * Node, axe runs its browser code in the test process.
 */
const axeSource = fs.readFileSync(createRequire(__filename).resolve('axe-core/axe.min.js'), 'utf8');

const axeOptions: RunOptions = {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
};

interface Violation {
  id: string;
  impact: string | null;
  help: string;
  nodes: { target: string[]; html: string; failureSummary?: string }[];
}

type BridgeWindow = Window & { electronAPI: ElectronAPI };

let app: ElectronApplication;
let page: Page;
let userDataDir: string;

/** axe's findings on the page as it is now, one line each, for a readable failure. */
async function audit(): Promise<string[]> {
  // Let anything entering finish (reduced motion makes that instant)
  await page.waitForTimeout(150);
  // Evaluated as a DevTools expression, which the page's CSP doesn't apply to
  if (!(await page.evaluate(() => 'axe' in window))) await page.evaluate(axeSource);
  const violations = await page.evaluate(async (options) => {
    const axe = (window as unknown as { axe: { run: (...args: unknown[]) => Promise<unknown> } })
      .axe;
    const result = (await axe.run(document, options)) as { violations: Violation[] };
    return result.violations;
  }, axeOptions);
  return violations.flatMap((v) =>
    v.nodes.map(
      (n) => `${v.id} (${v.impact}): ${n.html.slice(0, 160)}: ${n.failureSummary ?? v.help}`,
    ),
  );
}

async function settingsTab(name: string) {
  await page.getByRole('tab', { name }).click();
}

beforeAll(async () => {
  userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'focus-a11y-'));
  app = await electron.launch({
    args: [path.join(root, 'dist-electron', 'main', 'index.js'), '--no-sandbox'],
    cwd: root,
    env: { ...process.env, NODE_ENV: 'test', FOCUS_USER_DATA_DIR: userDataDir },
  });
  page = await app.firstWindow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
}, 60000);

afterAll(async () => {
  await app?.close();
  fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
});

describe('accessibility (WCAG 2.1 AA)', () => {
  for (const scheme of ['light', 'dark'] as const) {
    test(`every main screen passes in ${scheme}`, async () => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      const found: Record<string, string[]> = {};
      const check = async (screen: string) => {
        const issues = await audit();
        if (issues.length) found[screen] = issues;
      };

      if (scheme === 'light') {
        await page.getByRole('main', { name: 'Welcome to Focus Sessions' }).waitFor();
        await check('welcome');
        await page.getByRole('button', { name: 'Get started' }).click();
        // A running challenge, so today's check-in and the Challenges list have content
        const start = addDays(localDate(), -3);
        const end = addDays(localDate(), 26);
        const challenge = {
          id: 'a11y',
          name: 'Write every morning',
          startDate: start,
          endDate: end,
          durationDays: 30,
          status: 'active',
          days: createChallengeDays(start, end),
          createdAt: new Date(),
          updatedAt: new Date(),
          completedDays: 0,
          failedDays: 0,
          currentStreak: 0,
          longestStreak: 0,
        } as Challenge;
        await page.evaluate(
          (c) => (window as unknown as BridgeWindow).electronAPI.db.challenges.save(c),
          challenge,
        );
      }

      // Zen: each tool, and the focus timer running
      await page.getByTestId('timer-status').waitFor({ timeout: 20000 });
      await check('zen focus, ready');
      await page.getByRole('button', { name: 'Start focus' }).click();
      await page.getByRole('img', { name: /^The climb: 0% of the way up/ }).waitFor();
      await check('zen focus, running');
      await page.getByRole('button', { name: 'Stop session' }).click();
      await page.getByRole('tab', { name: 'Timer' }).click();
      await check('zen timer');
      await page.getByRole('tab', { name: 'Stopwatch' }).click();
      await check('zen stopwatch');
      await page.getByRole('tab', { name: 'Focus' }).click();

      // Dialogs
      await page.keyboard.press('Shift+Slash');
      await page.getByRole('dialog', { name: 'Keyboard shortcuts' }).waitFor();
      await check('keyboard shortcuts');
      await page.keyboard.press('Escape');

      await page.keyboard.press('Control+s');
      await page.getByRole('dialog', { name: 'Settings' }).waitFor();
      for (const tab of ['Timer', 'Notifications', 'Appearance', 'Data']) {
        await settingsTab(tab);
        await check(`settings: ${tab}`);
      }
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({ state: 'hidden' });

      // History, with the stopped session in it
      await page.keyboard.press('Control+h');
      await page.getByRole('heading', { name: 'History' }).waitFor();
      await check('history, loading');
      await page.getByRole('heading', { name: 'Last 12 weeks' }).waitFor();
      await check('history');
      await page.keyboard.press('Escape');

      // Dashboard and its Challenges, then Command Center
      await page.keyboard.press('Control+s');
      await settingsTab('Appearance');
      await page.getByRole('combobox').filter({ hasText: /^Zen:/ }).click();
      await page.getByRole('option', { name: /^Dashboard/ }).click();
      await page.getByRole('button', { name: 'Save changes' }).click();
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
      await page.getByRole('navigation', { name: 'Tools' }).waitFor();
      await page.getByRole('checkbox', { name: 'Write every morning' }).waitFor();
      await check('dashboard');
      await page.getByRole('button', { name: 'Start focus' }).click();
      await page.getByRole('img', { name: /^The climb: 0% of the way up/ }).waitFor();
      await check('dashboard, running');
      await page.getByRole('button', { name: 'Stop session' }).click();
      await page.getByRole('button', { name: 'Challenges' }).click();
      await page.getByRole('button', { name: 'New challenge' }).waitFor();
      await check('dashboard: challenges');
      await page.getByRole('button', { name: 'New challenge' }).click();
      await page.getByRole('dialog').waitFor();
      await check('new challenge');
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({ state: 'hidden' });

      await page.keyboard.press('Control+s');
      await settingsTab('Appearance');
      await page
        .getByRole('combobox')
        .filter({ hasText: /^Dashboard:/ })
        .click();
      await page.getByRole('option', { name: /^Command Center/ }).click();
      await page.getByRole('button', { name: 'Save changes' }).click();
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
      await page.getByRole('heading', { name: 'Your next session' }).waitFor();
      await check('command center');
      await page.getByRole('button', { name: 'Start focus' }).click();
      await page.getByRole('img', { name: /^The climb: 0% of the way up/ }).waitFor();
      await check('command center, running');
      await page.getByRole('button', { name: 'Stop session' }).click();

      // Back to Zen for the next scheme
      await page.keyboard.press('Control+s');
      await settingsTab('Appearance');
      await page
        .getByRole('combobox')
        .filter({ hasText: /^Command Center:/ })
        .click();
      await page.getByRole('option', { name: /^Zen/ }).click();
      await page.getByRole('button', { name: 'Save changes' }).click();
      await page.getByRole('dialog').waitFor({ state: 'hidden' });

      expect(found).toEqual({});
    }, 120000);
  }

  test('a running session can be driven by keyboard alone, with visible focus', async () => {
    const announcement = page.getByTestId('timer-announcement');
    await page.getByTestId('timer-status').waitFor();
    await page.mouse.move(1, 1);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

    await page.keyboard.press('Space');
    await expect.poll(() => announcement.textContent()).toBe('Focus.');

    // Tab through the page: the controls that fade while running stay reachable
    const reached: string[] = [];
    for (let i = 0; i < 30 && !reached.includes('Stop session'); i++) {
      await page.keyboard.press('Tab');
      reached.push(
        await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          return el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? '';
        }),
      );
    }
    expect(reached).toEqual(expect.arrayContaining(['Pause', 'Stop session']));

    // The focused control is drawn with a focus ring and is fully visible
    const focused = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const reveal = el.closest('.fs-reveal');
      return {
        outline: getComputedStyle(el).outlineStyle,
        opacity: reveal ? getComputedStyle(reveal).opacity : '1',
      };
    });
    expect(focused.outline).not.toBe('none');
    expect(focused.opacity).toBe('1');

    await page.keyboard.press('Enter');
    await expect.poll(() => announcement.textContent()).toBe('');
  }, 60000);
});
