# Changelog

All notable changes to Focus Sessions. A release's section is written by hand, or by
`npm run release` from the Conventional Commits since the one before (see docs/releasing.md).

## [0.3.1](https://github.com/GodzillaJim/my-clock-app/compare/v0.3.0...v0.3.1) (2026-12-12)

### New

- **The climb, in every layout.** Dashboard and Command Center now show it behind the timer too, not
  only Zen

### Fixed

- The Start menu shortcut stays on the installed app. Opening the portable version used to take it
  over, and an update then restarted the wrong copy. If yours was taken over, the app repairs it the
  next time you open it
- In Command Center, the timer stays in view when today's list of sessions is long

## [0.3.0](https://github.com/GodzillaJim/my-clock-app/compare/v0.2.0...v0.3.0) (2026-12-12)

A session is now a journey you can see, and the app sounds like itself.

### New

- **The climb.** In Zen, a climber heads up a mountain behind the timer. Focus climbs, breaks are
  camps, and the light turns to sunset on the way to the summit, where the flag goes up. In dark, a
  moon goes down instead. Longer sessions are bigger mountains. To turn it off: Settings →
  Appearance → _Show the session as a climb_
- **A kinder ending.** Stopping a session early now says _Done for now_, with the minutes you
  focused, instead of dropping back to the start
- **New sounds.** One soft bowl instead of a mix of pings and bells. Notes fall when a focus block
  ends and rise when the break is over. The old sounds are still there: Settings → Notifications →
  _Sound set_ → _Classic_. If you had picked your own sounds, you keep them

### Fixed

- The Timer and Stopwatch keep running when you change the layout
- A notification plays one sound, not two
- The Timer finishing no longer plays the sound for a finished focus session

### Faster

- With a session on screen, the app uses about a third of the processor time it did

### Known limits

- The installers aren't code-signed yet, so Windows SmartScreen warns on first run (_More info →
  Run anyway_)
- The portable `.exe` doesn't update itself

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
