# Releasing

Releases are cut on this machine with one command. There is no hosted CI
([ADR 0008](adr/0008-local-checks-instead-of-hosted-ci.md)).

```bash
npm run release
```

## Before the first release

- Sign in the GitHub CLI once: `gh auth login`. The script uses its sign-in to push the tag and
  publish the release. A `GH_TOKEN` in the environment works too. Never put a token in a file in
  this repository.
- Be on `main`, with nothing uncommitted, and level with `origin/main`.

## What it does

1. **Checks the repository.** It stops if:
   - the tree is not clean;
   - the branch is not `main`, or it differs from `origin/main`;
   - the GitHub CLI is not signed in;
   - the next version's tag is already on GitHub;
   - a version tag exists only in this clone (commit-and-tag-version would take it for the last
     release).
2. **Runs `npm run check` and `npm run perf`**: every check a push needs, and the performance
   budgets ([performance.md](performance.md)).
3. **Bumps the version**: [commit-and-tag-version](https://github.com/absolute-version/commit-and-tag-version)
   picks the next version from the Conventional Commits since the last release, updates
   `package.json` and `CHANGELOG.md`, commits `chore(release): x.y.z` and tags `vx.y.z`.
4. **Builds** the NSIS installer and the portable `.exe` into `release/<version>/`. It checks
   that all four files are there and that `latest.yml` names the installer with a checksum:
   - `FocusSessions-Setup-<version>.exe`
   - `FocusSessions-Setup-<version>.exe.blockmap`
   - `FocusSessions-<version>-portable.exe`
   - `latest.yml`

   Installed copies read `latest.yml` and the blockmap to find and download updates (#67).

5. **Pushes** `main` and the tag together (`git push --atomic`).
6. **Publishes a GitHub Release** for the tag with the four files, titled
   _Focus Sessions x.y.z_. Its notes are the version's section of `CHANGELOG.md`.

If step 3 or 4 fails, the version commit and tag are undone, so you can fix the problem and run
it again. Once step 5 has pushed, nothing is undone. If publishing then fails, the script prints
the `gh release create` command that finishes the job.

## Options

| Command                                      | What it does                                                   |
| -------------------------------------------- | -------------------------------------------------------------- |
| `npm run release -- --release-as minor`      | Choose the bump (`patch`, `minor`, `major`) or `1.0.0` exactly |
| `npm run release -- --dry-run`               | Every step except bumping, pushing and publishing              |
| `npm run release -- --dry-run --skip-checks` | Only the build, to try a packaging change in a minute or two   |

A dry run reports what would stop a release instead of stopping, and builds the current version.

## Versions

Before 1.0, commit-and-tag-version counts a `feat` as a patch (0.1.0 → 0.1.1). To ship features as
a minor version, pass `--release-as minor`.

## Not signed yet

The installers are not code-signed, so Windows SmartScreen warns on first run (_More info →
Run anyway_). Whether to sign is decision #68.
