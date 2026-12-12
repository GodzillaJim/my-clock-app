// `npm run test:installer`: install, update and uninstall, for real.
//
// Builds the installer twice, as versions 0.0.1 and 0.0.2 of an app with its
// own name, ID and data folder, so it can run beside an installed Focus
// Sessions without touching it. Then it checks that:
//   - updating keeps the person's data;
//   - uninstalling asks about the data, keeps it by default, and deletes it
//     only when told to.
// Run it after changing build/installer.nsh or the `nsis` part of
// electron-builder.json. It opens windows, so leave the mouse alone for a few
// minutes. `--no-build` reuses the installers from the last run.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  check,
  firstSession,
  historyHasSession,
  ready,
  runningVersion,
  until,
  usePackaged,
} from './packagedApp.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NAME = 'FocusInstallerTest';
const PACKAGE = 'focus-installer-test';
const outDir = path.join(root, 'release', 'installer-test');

const installDir = path.join(process.env.LOCALAPPDATA, 'Programs', NAME);
const exe = path.join(installDir, `${NAME}.exe`);
const uninstaller = path.join(installDir, `Uninstall ${NAME}.exe`);
/** Where Electron keeps this app's data, and the updater its downloads. */
const data = path.join(process.env.APPDATA, PACKAGE);
const database = path.join(data, 'focus-sessions.db');
const updaterCache = path.join(process.env.LOCALAPPDATA, `${PACKAGE}-updater`);

const setup = (version) => path.join(outDir, `FocusSessions-Setup-${version}.exe`);

function build(version) {
  console.log(`Building ${NAME} ${version}`);
  const overrides = {
    appId: 'com.focussessions.installertest',
    productName: NAME,
    'extraMetadata.name': PACKAGE,
    'extraMetadata.version': version,
    'directories.output': 'release/installer-test',
    'nsis.shortcutName': NAME,
    'nsis.createDesktopShortcut': 'false',
    compression: 'store',
  };
  const args = Object.entries(overrides).map(([key, value]) => `-c.${key}=${value}`);
  const result = spawnSync(
    'npx',
    ['electron-builder', '--win', 'nsis', '--publish', 'never', ...args],
    { cwd: root, shell: true, encoding: 'utf8' },
  );
  check(result.status === 0, `The build failed:\n${result.stdout}\n${result.stderr}`);
}

function install(version, ...args) {
  const result = spawnSync(setup(version), ['/S', '/currentuser', ...args], { timeout: 180_000 });
  check(result.status === 0, `Installing ${version} failed (code ${result.status}).`);
  check(fs.existsSync(exe), `${version} installed, but ${exe} is missing.`);
}

/** The uninstaller runs as a copy of itself, so it is done when the app's folder has gone. */
const uninstalled = () =>
  until(() => !fs.existsSync(installDir), 'The uninstaller left the app behind.', 60);

/**
 * Runs the uninstaller's window as a person would, picking `choice`. It is a
 * classic Windows dialog, so each control is a window that takes a click.
 */
const CLICK_THROUGH = `
  $ErrorActionPreference = 'Stop'
  Add-Type -TypeDefinition @'
    using System; using System.Runtime.InteropServices; using System.Text;
    public static class Dialog {
      delegate bool Each(IntPtr window, IntPtr arg);
      [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string type, string title);
      [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, Each each, IntPtr arg);
      [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int max);
      [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
      [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr window);
      [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr window, int message, IntPtr a, IntPtr b);
      [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, int message, IntPtr a, IntPtr b);
      public static IntPtr Find(string title, string label) {
        IntPtr dialog = FindWindow("#32770", title), found = IntPtr.Zero;
        // The title gains a space once uninstalling starts
        if (dialog == IntPtr.Zero) dialog = FindWindow("#32770", title + " ");
        if (dialog == IntPtr.Zero) return found;
        EnumChildWindows(dialog, (window, arg) => {
          var text = new StringBuilder(256);
          GetWindowText(window, text, 256);
          if (text.ToString().Replace("&", "") != label) return true;
          if (!IsWindowVisible(window) || !IsWindowEnabled(window)) return true;
          found = window;
          return false;
        }, IntPtr.Zero);
        return found;
      }
    }
'@
  # Don't leave the window open if a step fails
  trap {
    Get-CimInstance Win32_Process |
      Where-Object { $_.Name -like 'Un*.exe' -and $_.CommandLine -like '*\\${NAME}\\*' } |
      ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
    break
  }
  function Wait-Control($label) {
    for ($i = 0; $i -lt 240; $i++) {
      $control = [Dialog]::Find('${NAME} Uninstall', $label)
      if ($control -ne [IntPtr]::Zero) { return $control }
      Start-Sleep -Milliseconds 250
    }
    throw "The uninstaller shows no '$label'."
  }
  $click = 0xF5; $isChecked = 0xF0
  function Click($label) { [void][Dialog]::PostMessage((Wait-Control $label), $click, 0, 0) }

  Start-Process $env:TEST_UNINSTALLER -ArgumentList '/currentuser'
  Click 'Next >'
  if ([Dialog]::SendMessage((Wait-Control 'Keep my data'), $isChecked, 0, 0) -ne 1) {
    throw 'Keeping the data is not the default.'
  }
  [void][Dialog]::SendMessage((Wait-Control $env:TEST_CHOICE), $click, 0, 0)
  Click 'Uninstall'
  Click 'Finish'
`;

async function uninstallByHand(choice) {
  const result = spawnSync(
    'powershell',
    ['-NoProfile', '-NonInteractive', '-Command', CLICK_THROUGH],
    {
      env: { ...process.env, TEST_UNINSTALLER: uninstaller, TEST_CHOICE: choice },
      encoding: 'utf8',
    },
  );
  check(result.status === 0, `Uninstalling by hand failed:\n${result.stderr}`);
  await uninstalled();
}

function removeLeftovers() {
  if (fs.existsSync(uninstaller)) spawnSync(uninstaller, ['/S', `_?=${installDir}`]);
  for (const folder of [installDir, data, `${data}-deleted`, updaterCache]) {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
}

const use = (steps) => usePackaged(exe, { profile: data }, steps);
const opensWithHistory = (version) =>
  use(async (page) => {
    await ready(page);
    const running = await runningVersion(page);
    check(running === version, `The app says it is ${running}, not ${version}.`);
    await historyHasSession(page);
  });

try {
  removeLeftovers();
  if (!process.argv.includes('--no-build')) {
    build('0.0.1');
    build('0.0.2');
  }

  console.log('Installing 0.0.1 and running a session');
  install('0.0.1');
  await use(async (page) => {
    await firstSession(page);
    await historyHasSession(page);
  });

  console.log('Updating to 0.0.2 as the app does: the session is still there');
  install('0.0.2', '--updated');
  await opensWithHistory('0.0.2');

  console.log('Uninstalling silently: the data stays, the updater’s downloads go');
  check(fs.existsSync(updaterCache), 'The installer kept no copy for the updater.');
  spawnSync(uninstaller, ['/S']);
  await uninstalled();
  check(fs.existsSync(database), 'A silent uninstall deleted the data.');
  check(!fs.existsSync(updaterCache), 'The updater’s downloads are still there.');

  console.log('Uninstalling by hand, keeping the data: it is there after installing again');
  install('0.0.2');
  await uninstallByHand('Keep my data');
  check(fs.existsSync(database), 'The data was deleted, though it was to be kept.');
  install('0.0.2');
  await opensWithHistory('0.0.2');

  console.log('Uninstalling by hand, deleting the data: nothing is left');
  await uninstallByHand('Delete my data');
  for (const folder of [data, `${data}-deleted`, updaterCache]) {
    check(!fs.existsSync(folder), `${folder} is still there.`);
  }

  console.log('The installer works.');
} catch (error) {
  console.error(`\n✖ ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
} finally {
  removeLeftovers();
}
