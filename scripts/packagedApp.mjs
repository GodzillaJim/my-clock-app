// Drives a packaged copy of the app (the unpacked build, the portable .exe or an
// installed one) the way the e2e suite drives the source: scripts/smoke.mjs and
// scripts/installerTest.mjs use it. Playwright can't start a packaged build
// itself (its Node inspector is switched off), so this connects to the window
// through Chromium's remote debugging port instead.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { chromium } from 'playwright';

export function check(ok, message) {
  if (!ok) throw new Error(message);
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits until `isTrue()`, and fails with `message` if that takes longer than `seconds`. */
export async function until(isTrue, message, seconds = 10) {
  for (const started = Date.now(); !isTrue(); await wait(250)) {
    check(Date.now() - started < seconds * 1000, message);
  }
}

/** Unpacking the portable .exe and a first virus scan can take a while. */
const START_TIMEOUT_MS = 90_000;
const QUIT_TIMEOUT_MS = 15_000;

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/**
 * Starts `exe` on the data in `profile` and returns its window (a Playwright
 * page), the errors it reports, and `quit`.
 *
 * It runs as a test, so it shows no notifications and plays no sound on the
 * desktop it shares. `asUser` runs it as a person would instead, with the
 * updater: only open it that way, since a first notification would point the
 * Start menu shortcut at this copy (docs/releasing.md).
 */
async function launchPackaged(exe, { profile, asUser = false }) {
  const port = await freePort();
  const env = { ...process.env, NODE_ENV: 'test', FOCUS_USER_DATA_DIR: profile };
  if (asUser) delete env.NODE_ENV;
  const child = spawn(exe, [`--remote-debugging-port=${port}`], { env, stdio: 'ignore' });
  const exited = new Promise((resolve) => child.once('exit', (code) => resolve(code ?? 'killed')));
  let spawnError = null;
  child.once('error', (error) => (spawnError = error));
  const kill = () => {
    try {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } catch {
      // It has gone already
    }
  };

  let browser;
  for (const started = Date.now(); !browser;) {
    if (spawnError) throw spawnError;
    if (child.exitCode !== null) throw new Error(`The app quit at launch (code ${child.exitCode})`);
    if (Date.now() - started > START_TIMEOUT_MS) {
      kill();
      throw new Error(`The app did not open within ${START_TIMEOUT_MS / 1000} s`);
    }
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => null);
    if (!browser) await wait(250);
  }

  try {
    const context = browser.contexts()[0];
    const page =
      context.pages()[0] ??
      (await context.waitForEvent('page').catch(() => {
        throw new Error('The app started but opened no window.');
      }));
    page.setDefaultTimeout(30_000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    return {
      page,
      errors,
      /** Quits as the tray menu does; returns false if it had to be killed. */
      quit: async () => {
        const cdp = await browser.newBrowserCDPSession();
        await cdp.send('Browser.close').catch(() => {});
        const code = await Promise.race([exited, wait(QUIT_TIMEOUT_MS).then(() => null)]);
        if (code === null) kill();
        await browser.close().catch(() => {});
        return code !== null;
      },
      kill,
    };
  } catch (error) {
    kill();
    throw error;
  }
}

/** What the app has logged in `profile`. */
export function appLog(profile) {
  const file = path.join(profile, 'logs', 'main.log');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

/** The lines it logged as errors. */
function loggedErrors(profile) {
  const log = appLog(profile);
  if (!log) return ['The app wrote no log.'];
  return log.split(/\r?\n/).filter((line) => line.includes('[error]'));
}

/**
 * Opens `exe` (see `launchPackaged`), runs `steps` on its window and quits it.
 * Fails if a step does, or if the app reports an error or won't quit.
 */
export async function usePackaged(exe, options, steps) {
  const loggedBefore = fs.existsSync(options.profile) ? loggedErrors(options.profile).length : 0;
  let app = null;
  let failure = null;
  try {
    app = await launchPackaged(exe, options);
    await steps(app.page);
  } catch (error) {
    failure = error;
  }
  const quit = app ? await app.quit() : true;
  const errors = [...(app?.errors ?? []), ...loggedErrors(options.profile).slice(loggedBefore)];
  const details = errors.map((error) => `\n    ${error}`).join('');
  // What the app reported usually explains the step that failed
  if (failure) throw new Error(`${failure.message}${details && `\n  The app reported:${details}`}`);
  check(quit, 'The app did not quit when asked.');
  check(errors.length === 0, `The app reported errors:${details}`);
}

/** Waits for the timer, ready to start: not the welcome a first launch shows. */
export const ready = (page) => page.getByRole('button', { name: 'Start focus' }).waitFor();

export const runningVersion = (page) =>
  page.evaluate(() => globalThis.electronAPI.updates.getStatus().then((s) => s.currentVersion));

/** A new person's first use: past the welcome, then 11 minutes of focus on a fast clock. */
export async function firstSession(page) {
  await page.getByRole('button', { name: 'Get started' }).click();
  await ready(page);
  await page.clock.install();
  await page.reload();
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.getByTestId('climb-scene').waitFor();
  // In short steps, as the timer ticks; one jump would look like the computer had slept
  for (let second = 0; second < 11 * 60; second += 25) await page.clock.fastForward(25_000);
  await page.getByRole('button', { name: 'Stop session' }).click({ force: true });
  await page.clock.runFor(1000);
}

/** The session from `firstSession` is in History. */
export async function historyHasSession(page) {
  await page.keyboard.press('Control+h');
  await page.getByRole('heading', { name: 'History' }).waitFor();
  await page
    .getByText(/\b11 min/)
    .first()
    .waitFor();
}
