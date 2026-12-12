// `npm run smoke`: does the packaged app in release/<version>/ work?
//
// The e2e suite runs the app from source. This runs what people get: code
// inside app.asar, the native SQLite module outside it, the extra icons. It
// opens the unpacked build the installer carries, runs a session in it, then
// opens the portable .exe on the same data. `npm run release` stops if it
// fails. It uses a throwaway data folder and never touches an installed copy.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  appLog,
  check,
  firstSession,
  historyHasSession,
  ready,
  runningVersion,
  until,
  usePackaged,
} from './packagedApp.mjs';
import { expectedArtifacts } from './releaseSteps.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const outDir = path.join(root, 'release', version);
const unpacked = path.join(outDir, 'win-unpacked', 'Focus Sessions.exe');
const portable = path.join(outDir, expectedArtifacts(version).portable);

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'focus-smoke-'));
try {
  for (const exe of [unpacked, portable]) {
    check(fs.existsSync(exe), `${path.relative(root, exe)} is missing. Build it: npm run dist.`);
  }
  console.log(`Trying the packaged ${version}`);

  console.log('  The installed build runs a session and saves it');
  await usePackaged(unpacked, { profile }, async (page) => {
    check(page.url().startsWith('app://'), `The window opened ${page.url()}.`);
    await firstSession(page);
    await historyHasSession(page);
  });

  console.log('  It starts again with its updater');
  await usePackaged(unpacked, { profile, asUser: true }, async (page) => {
    await ready(page);
    const running = await runningVersion(page);
    check(running === version, `The app says it is ${running}, not ${version}.`);
    // It loads just after the window; without it, this release could never be updated
    await until(() => appLog(profile).includes('Updates are on'), 'The updater did not load.');
  });

  console.log('  The portable .exe opens with the same data');
  await usePackaged(portable, { profile }, async (page) => {
    await ready(page);
    await historyHasSession(page);
  });

  console.log('The packaged app works.');
} catch (error) {
  console.error(`\n✖ ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
} finally {
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
}
