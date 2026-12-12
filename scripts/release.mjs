// `npm run release`: cut a Windows release from main, on this machine.
//
//   npm run release                         next version from the commits since the last release
//   npm run release -- --release-as minor   or patch, major, or an exact version like 1.0.0
//   npm run release -- --skip-changelog     use the CHANGELOG.md section already written for it
//   npm run release -- --dry-run            everything except the version bump, push and upload
//   npm run release -- --dry-run --skip-checks   just build and try the packaged app
//
// Steps: check the repository is ready, run `npm run check` and `npm run perf`,
// bump the version and tag it (commit-and-tag-version, which writes
// CHANGELOG.md), build the NSIS installer and portable .exe, check the files,
// try the packaged app (scripts/smoke.mjs), push the commit and tag, then
// publish a GitHub Release with the installers and latest.yml (which installed
// copies read to update). If anything fails before the push, the version commit
// and tag are undone.
//
// GitHub access comes from the GitHub CLI's own sign-in (`gh auth login`) or
// a GH_TOKEN in the environment; the script never stores or prints a token.
// See docs/releasing.md.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  artifactProblems,
  expectedArtifacts,
  localOnlyTags,
  parseNextVersion,
  preflightProblems,
  releaseNotes,
  remoteTagNames,
} from './releaseSteps.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const skipChecks = args.includes('--skip-checks');
const skipChangelog = args.includes('--skip-changelog');
const releaseAsIndex = args.indexOf('--release-as');
const releaseAs = releaseAsIndex === -1 ? null : args[releaseAsIndex + 1];

if (skipChecks && !dryRun) fail('--skip-checks only works with --dry-run.');
if (releaseAsIndex !== -1 && !releaseAs)
  fail('--release-as needs a value: patch, minor, major or a version.');

// npm and npx are .cmd scripts on Windows, which only start through a shell. Nothing
// else does: a shell would split arguments with spaces in them.
const needsShell = (command) =>
  process.platform === 'win32' && (command === 'npm' || command === 'npx');

function step(title) {
  console.log(`\n▸ ${title}`);
}

function fail(message) {
  console.error(`\n✖ ${message}`);
  process.exit(1);
}

/** Runs a command with its output shown; throws if it fails. */
function run(command, commandArgs) {
  const result = spawnSync(command, commandArgs, {
    cwd: root,
    stdio: 'inherit',
    shell: needsShell(command),
  });
  if (result.status !== 0) throw new Error(`${command} ${commandArgs.join(' ')} failed`);
}

/** Runs a command and returns its output, or null if it fails. */
function capture(command, commandArgs) {
  try {
    return execFileSync(command, commandArgs, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: needsShell(command),
    }).trim();
  } catch {
    return null;
  }
}

const git = (...gitArgs) => capture('git', gitArgs) ?? '';
const npx = (...npxArgs) => run('npx', npxArgs);
const bumpArgs = [
  ...(releaseAs ? ['--release-as', releaseAs] : []),
  ...(skipChangelog ? ['--skip.changelog'] : []),
];

// 1. Is the repository ready?
step('Checking the repository');
git('fetch', '--quiet', 'origin');
const remoteTags = remoteTagNames(git('ls-remote', '--tags', 'origin'));
const dryBump = capture('npx', ['commit-and-tag-version', '--dry-run', ...bumpArgs]) ?? '';
const next = parseNextVersion(dryBump);
const problems = preflightProblems({
  status: git('status', '--porcelain'),
  head: git('rev-parse', 'HEAD'),
  originMain: git('rev-parse', 'origin/main'),
  ghSignedIn: capture('gh', ['auth', 'status']) !== null,
  localOnlyTags: localOnlyTags(git('tag', '--list').split(/\r?\n/).filter(Boolean), remoteTags),
  remoteTags,
  next: next?.to ?? null,
});
for (const problem of problems) console.log(`  ${dryRun ? '!' : '✖'} ${problem}`);
if (problems.length > 0 && !dryRun) fail('Not releasing until these are fixed.');
if (next)
  console.log(
    `  Next version: ${next.from} → ${next.to}${dryRun ? ' (not bumped in a dry run)' : ''}`,
  );

// 2. Everything a push needs, and the performance budgets
if (skipChecks) {
  console.log('\n▸ Skipping npm run check and npm run perf (--skip-checks)');
} else {
  step('npm run check');
  run('npm', ['run', 'check']);
  step('npm run perf');
  run('npm', ['run', 'perf']);
}

// 3. Bump, build and check the files; undo the bump if any of it fails
const before = git('rev-parse', 'HEAD');
let tagged = null;
let pushed = null;
try {
  if (skipChangelog && !dryRun) {
    const written = releaseNotes(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), next.to);
    if (!written) throw new Error(`--skip-changelog: CHANGELOG.md has no section for ${next.to}.`);
  }
  if (!dryRun) {
    step(`Bumping the version to ${next.to}`);
    npx('commit-and-tag-version', ...bumpArgs);
    tagged = `v${next.to}`;
  }
  const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
  const outDir = path.join(root, 'release', version);

  step(`Building ${version}`);
  fs.rmSync(outDir, { recursive: true, force: true });
  npx('vite', 'build');
  npx('electron-builder', '--win', '--publish', 'never');

  step('Checking the build');
  const names = fs.existsSync(outDir) ? fs.readdirSync(outDir) : [];
  const latestPath = path.join(outDir, 'latest.yml');
  const latestYml = fs.existsSync(latestPath) ? fs.readFileSync(latestPath, 'utf8') : null;
  const buildProblems = artifactProblems(version, names, latestYml);
  if (buildProblems.length > 0) throw new Error(buildProblems.join('\n  '));
  const files = Object.values(expectedArtifacts(version)).map((name) => path.join(outDir, name));
  for (const file of files) {
    const mb = (fs.statSync(file).size / 1024 / 1024).toFixed(1);
    console.log(`  ${path.relative(root, file)} (${mb} MB)`);
  }

  // Does what was just built start, and work? The checks above ran from source
  step('Trying the packaged app');
  run('node', [path.join(root, 'scripts', 'smoke.mjs')]);

  if (dryRun) {
    console.log('\n✔ Dry run done: nothing was bumped, pushed or published.');
    process.exit(0);
  }

  // 4. Publish: the tag first, then the release that hangs off it
  step(`Pushing to main, with ${tagged}`);
  run('git', ['push', '--atomic', 'origin', 'HEAD:main', tagged]);
  // Pushed: from here on, undoing would rewrite published history
  pushed = tagged;
  tagged = null;

  step(`Publishing the GitHub Release ${`v${version}`}`);
  const notesFile = path.join(outDir, 'release-notes.md');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  fs.writeFileSync(notesFile, releaseNotes(changelog, version) || `Focus Sessions ${version}.`);
  run('gh', [
    'release',
    'create',
    `v${version}`,
    ...files,
    '--verify-tag',
    '--title',
    `Focus Sessions ${version}`,
    '--notes-file',
    notesFile,
  ]);
  console.log(
    `\n✔ Released ${version}: ${capture('gh', ['release', 'view', `v${version}`, '--json', 'url', '-q', '.url'])}`,
  );
} catch (error) {
  if (tagged) {
    console.error(
      `\nUndoing the version bump: deleting ${tagged} and resetting to ${before.slice(0, 7)}.`,
    );
    git('tag', '-d', tagged);
    git('reset', '--hard', before);
  }
  if (pushed) {
    console.error(
      `
${pushed} is pushed but has no release yet. Fix the problem below, then publish the ` +
        `files in release/${pushed.slice(1)}/ with \`gh release create ${pushed} --verify-tag\`.`,
    );
  }
  fail(error instanceof Error ? error.message : String(error));
}
