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
- Run it from a checkout at exactly `origin/main`, with nothing uncommitted: `main` itself after a
  pull, or any branch or worktree level with it. The version commit is pushed to `main`.

## What it does

1. **Checks the repository.** It stops if:
   - the tree is not clean;
   - the checkout is not at `origin/main`;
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

5. **Tries the packaged app** (`npm run smoke`). The e2e suite runs the app from source; this runs
   what people get. It opens the build inside the installer and the portable `.exe` on a throwaway
   data folder, runs a session, finds it in History after a restart, and checks that the updater
   loads and nothing is logged as an error. It takes under a minute.
6. **Pushes** the version commit to `main` and the tag together (`git push --atomic`).
7. **Publishes a GitHub Release** for the tag with the four files, titled
   _Focus Sessions x.y.z_. Its notes are the version's section of `CHANGELOG.md`.

If step 3, 4 or 5 fails, the version commit and tag are undone, so you can fix the problem and run
it again. Once step 6 has pushed, nothing is undone. If publishing then fails, the script prints
the `gh release create` command that finishes the job.

## Options

| Command                                      | What it does                                                   |
| -------------------------------------------- | -------------------------------------------------------------- |
| `npm run release -- --release-as minor`      | Choose the bump (`patch`, `minor`, `major`) or `1.0.0` exactly |
| `npm run release -- --skip-changelog`        | Keep the `CHANGELOG.md` section you wrote for this version     |
| `npm run release -- --dry-run`               | Every step except bumping, pushing and publishing              |
| `npm run release -- --dry-run --skip-checks` | Only the build and `npm run smoke`, to try a packaging change  |

A dry run reports what would stop a release instead of stopping, and builds the current version.

## Versions

Before 1.0, commit-and-tag-version counts a `feat` as a patch (0.1.0 → 0.1.1). To ship features as
a minor version, pass `--release-as minor`.

## How installed copies update

The installed app (not the portable `.exe`, and not `npm run dev`) checks the newest GitHub Release
30 seconds after launch and every 6 hours. When `latest.yml` there has a higher version, the app
downloads the installer in the background, using the blockmap to fetch only the changed blocks. It
installs when the app quits. Between sessions the app offers _Restart now_. Settings → Data shows
the version and has _Check for updates_. Code: `electron/main/updates.ts`.

A release is only offered once it's published. A draft or a missing `latest.yml` means nothing is
offered, so publish through `npm run release`, which uploads all four files.

### Trying a packaged build

To run `win-unpacked\Focus Sessions.exe` beside your own copy, set `FOCUS_USER_DATA_DIR` to an empty
folder so it doesn't open your data, and `NODE_ENV=test` so it shows no Windows notifications. The
first notification from any copy makes Electron point the Start menu shortcut at that copy; the app
puts it back (`electron/main/startMenuShortcut.ts`), but a build older than 0.3.1 doesn't.

### Installing, updating and uninstalling

The uninstaller asks whether to keep or delete the person's data, and keeps it unless told otherwise.
Updates never touch it. A silent uninstall (`/S`) keeps it too, unless given `--delete-app-data`.
The updater's downloads always go. Code: `build/installer.nsh`.

```bash
npm run test:installer
```

does all of it for real: install, run a session, update, uninstall silently, then uninstall through
the window with each choice. Run it after changing `build/installer.nsh` or `nsis` in
`electron-builder.json`. It takes about five minutes and opens windows. Its app has its own name, ID
and data folder (`FocusInstallerTest`), so your installed copy can keep running.

### Checking an update end to end

Do this once with the first two releases, and again after changing anything in `updates.ts` or
`electron-builder.json`:

1. Install version N from its GitHub Release (`FocusSessions-Setup-N.exe`). Start a session and let
   it finish, so there is data to keep.
2. Release N+1 with `npm run release`.
3. In the installed N, open Settings → Data → _Check for updates_. It should show the download,
   then "N+1 is ready".
4. Click _Restart now_ (or quit from the tray). The app should start again as N+1. Settings shows
   the new version, and History still has the session from step 1.
5. `%APPDATA%\focus-sessions\logs\main.log` has the updater's lines (scopes `updates` and `updater`)
   if anything went wrong.

## Not signed yet

The installers are not code-signed, so Windows SmartScreen warns on first run (_More info →
Run anyway_). Whether to sign is decision #68.
