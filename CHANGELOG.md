# Changelog

All notable changes to Focus Sessions. From 0.2.0 on, each release's section is written by
`npm run release` from the Conventional Commits since the one before (see docs/releasing.md).

## [0.2.0](https://github.com/GodzillaJim/my-clock-app/releases/tag/v0.2.0) (2026-11-29)

The first public release: a quiet Windows focus timer.

### The timer

- Pick a length and start. A long session is split into focus blocks with breaks between them,
  which run back to back or wait for you (_Pause between blocks_)
- Pause, resume, skip and stop. The timer shows when the block and the session end
- Countdown timer, stopwatch, and multi-day Challenges with a one-click check-in for today
- Three layouts: _Zen_ (just the timer), _Dashboard_ and _Command Center_, with a welcome on first
  launch to choose one

### On Windows

- Runs in the tray. Closing the window keeps it running there, or quits if you prefer
- The taskbar button fills with the current block's progress. Buttons under its thumbnail,
  the jump list (_Start focus_, _Start a break_), the tray menu and notification buttons
  (_Skip the break_, _5 more minutes_) control a session without opening the window
- The title bar takes the app's light or dark theme
- Updates itself from GitHub Releases: downloads in the background and installs when you quit

### Your data

- Everything stays on this computer, in SQLite
- If the app or PC goes down mid-session, the next launch offers to resume it
- The timer stays right through sleep, hibernation and clock changes
- Export, import, back up and restore all data. A backup is made before every upgrade
- History: today in a sentence, a 12-week heatmap, a timeline of any day and your 30-day rhythm

### Look, feel and access

- One calm style in light and dark that follows Windows
- Keyboard first: Space, Ctrl+1–4, Ctrl+S, Ctrl+H, global shortcuts, and `?` lists them all
- WCAG 2.1 AA, checked with axe on every main screen in light and dark; no motion when Windows'
  animation effects are off

### Known limits

- The installers aren't code-signed yet, so Windows SmartScreen warns on first run (_More info →
  Run anyway_)
- The portable `.exe` doesn't update itself
