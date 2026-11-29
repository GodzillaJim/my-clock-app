// The decisions `npm run release` makes, without running anything: what must
// be true before releasing, which version comes next, which files a build must
// produce, and the release notes. scripts/release.mjs runs the commands;
// test/releaseSteps.test.ts covers these.

/** The files electron-builder.json makes for a version, in release/<version>/. */
export function expectedArtifacts(version) {
  const setup = `FocusSessions-Setup-${version}.exe`;
  return {
    setup,
    blockmap: `${setup}.blockmap`,
    portable: `FocusSessions-${version}-portable.exe`,
    // What an installed app reads to find (and verify) the next update
    updateInfo: 'latest.yml',
  };
}

/** The version commit-and-tag-version would release, from its `--dry-run` output. */
export function parseNextVersion(output) {
  const match = output.match(/bumping version in package\.json from (\S+) to (\S+)/);
  return match ? { from: match[1], to: match[2] } : null;
}

/**
 * Everything that would make a release wrong, as one line each. Empty means go.
 * In a dry run the same problems are only reported, since nothing is published.
 */
export function preflightProblems(repo) {
  const problems = [];
  if (repo.status.trim() !== '') {
    problems.push('The working tree has changes. Commit or stash them first.');
  }
  // Any checkout exactly at origin/main will do (main itself, or a worktree): the
  // version commit is pushed to main from it
  if (repo.head !== repo.originMain) {
    problems.push('This checkout is not at origin/main. Pull, or check out origin/main, first.');
  }
  if (!repo.ghSignedIn) {
    problems.push('The GitHub CLI is not signed in. Run `gh auth login` (or set GH_TOKEN).');
  }
  if (repo.localOnlyTags.length > 0) {
    // commit-and-tag-version takes the highest version tag as the last release
    problems.push(
      `These tags exist only in this clone and would be taken for past releases: ` +
        `${repo.localOnlyTags.join(', ')}. Remove them with \`git tag -d ${repo.localOnlyTags.join(' ')}\`.`,
    );
  }
  if (repo.next && repo.remoteTags.includes(`v${repo.next}`)) {
    problems.push(`v${repo.next} is already on GitHub.`);
  }
  if (!repo.next) {
    problems.push('Could not work out the next version from commit-and-tag-version.');
  }
  return problems;
}

/** Version tags (v1.2.3) in `local` that `remote` doesn't have. */
export function localOnlyTags(local, remote) {
  const isVersion = (tag) => /^v\d+\.\d+\.\d+/.test(tag);
  return local.filter((tag) => isVersion(tag) && !remote.includes(tag));
}

/** Tag names from `git ls-remote --tags origin` output (peeled ^{} lines skipped). */
export function remoteTagNames(lsRemote) {
  return lsRemote
    .split(/\r?\n/)
    .map((line) => line.split('\t')[1] ?? '')
    .filter((ref) => ref.startsWith('refs/tags/') && !ref.endsWith('^{}'))
    .map((ref) => ref.slice('refs/tags/'.length));
}

/**
 * Problems with a finished build, one line each: `names` are the files in
 * release/<version>/, `latestYml` the text of latest.yml (null when missing).
 */
export function artifactProblems(version, names, latestYml) {
  const expected = expectedArtifacts(version);
  const problems = Object.values(expected)
    .filter((name) => !names.includes(name))
    .map((name) => `Missing ${name}.`);
  if (latestYml !== null) {
    if (!latestYml.includes(`version: ${version}`)) {
      problems.push(`latest.yml is not for ${version}.`);
    }
    if (!latestYml.includes(`path: ${expected.setup}`)) {
      problems.push(`latest.yml does not point at ${expected.setup}.`);
    }
    if (!/sha512: \S+/.test(latestYml)) problems.push('latest.yml has no checksum.');
  }
  return problems;
}

/**
 * The CHANGELOG.md section for `version`, without its heading: the release
 * notes. commit-and-tag-version heads minor releases with `##` and patches
 * with `###`.
 */
export function releaseNotes(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const escaped = version.replace(/\./g, '\\.');
  const heading = new RegExp(`^#{2,3} \\[?${escaped}\\]?[ (]`);
  const start = lines.findIndex((line) => heading.test(line));
  if (start === -1) return '';
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^#{2,3} \[?\d+\.\d+\.\d+/.test(line));
  return (end === -1 ? rest : rest.slice(0, end)).join('\n').trim();
}
