# Accessibility

The target is **WCAG 2.1 level AA**, in the light and dark schemes and in all three layouts.

## Checked on every `npm run check`

| What                                                                                                                                               | How                                                                                                                                                                                                                                 | Where                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| WCAG 2.1 A and AA rules that can be tested automatically: names, roles, ARIA use, contrast of rendered text, labels                                | axe-core runs on the welcome, Zen (each tool, ready and running), the shortcuts dialog, every Settings tab, History (loading and loaded), the Dashboard, Challenges, the New challenge dialog and Command Center, in light and dark | `test/a11y.spec.ts`                                   |
| Contrast of every colour pairing the app draws, including ones not on screen during the run: text 4.5:1, controls and meaningful graphics 3:1      | Computed from the design tokens                                                                                                                                                                                                     | `src/theme/__tests__/contrast.test.ts`                |
| A running session can be driven by keyboard alone; the controls that fade while running stay reachable and become visible on focus; focus is drawn | Tabs through the running timer                                                                                                                                                                                                      | `test/a11y.spec.ts`                                   |
| Timer changes are announced: what is running, a pause, waiting for the next block, a finished session                                              | One live region for the whole app                                                                                                                                                                                                   | `src/features/timer/announce.ts`, `test/a11y.spec.ts` |
| Nothing moves when Windows "Animation effects" is off                                                                                              | Every element's transition and animation time is zero                                                                                                                                                                               | `test/e2e.spec.ts`                                    |

## Checked by hand (#63)

- **Text at 200%** (1.4.4, 1.4.10): at zoom 2 the timer and Settings stay readable and scroll in one direction only.
- **Windows contrast themes** (forced colours): selection must not rely on a fill. The selected tab and toggle use the system highlight, primary buttons get a border, and the Dashboard's current tool is outlined. The window buttons take the title strip's computed colours, which are the contrast theme's system colours.
- **Keyboard**: every control is reachable with Tab. Composite widgets move with the arrow keys and are one tab stop each: the Zen tools, the History heatmap and the challenge calendar. Esc closes the top layer.

## Known gaps

- **Screen-reader walkthrough**: the names, roles and announcements are tested, but a full pass with Narrator by a person has not been done yet.
- **Contrast themes**: the timer ring's track and the heatmap's levels are drawn in colour, so they flatten in a contrast theme. The same information is in text (the time left; each day's label and summary).

## When adding UI

- Give every control a name. An icon button needs an `aria-label`; a setting's control takes its row's ids (`SettingRow`).
- Use a token for colour; the contrast test covers tokens, not one-off values.
- A tooltip is not a name: use `describeChild`, or a visible or visually hidden label.
- Run `npm run check`; `test/a11y.spec.ts` covers the main screens.
