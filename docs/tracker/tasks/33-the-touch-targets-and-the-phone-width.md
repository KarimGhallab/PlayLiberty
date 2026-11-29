# 33: The touch targets and the phone width

**Status:** resolved
**Labels:** `bug`, `ready-for-agent`

## Outcome

All three controls now reach 44x44 without changing what they draw, and the phone width has its own Playwright project.

Each of the three grows a `::before` of exactly `var(--control-touch)`, centred on the control. The first cut sized that box from the drawn border box with a negative `inset`, which was 2px short on every one of them: an absolutely positioned pseudo-element is contained by the _padding_ box, so the 1px border came off the target. A centred 44px box has no such arithmetic, and the measurement test is what caught the difference.

- `VolumeControl.module.scss`: the mute gains `position: relative` and the target; it draws 36x36 as before.
- `PlaylistSkipSetting.module.scss`: the switch gains the target. Its 11px vertical reach sits inside the 20px gap the detail's side column keeps between blocks, and no ancestor clips it: on a phone `__left` is `display: contents`, so its `overflow-y: auto` generates no box. The drawn box stays 40x22.
- `TrackRow.module.scss`: the lane control gains `position: relative` and the target; it draws `--control-size-inline` (28x28) as before. The lane stacks above the row's own play layer, so the grown box takes the presses at its edge, which is the trade this ticket named.

`e2e/tests/phone.spec.ts` is the phone width, and only it, so a desk layout cannot satisfy it:

- The `phone` project runs 390x844 with `hasTouch` and `isMobile`, restricted by `testMatch` to that file while `chromium` takes `testIgnore`, so the desk suite runs what it always ran and the project cost is the four journeys below.
- `the gallery draws the phone grid` reads the first two items' boxes: they share a row and the second is to the right of the first. That is the card grid's own 160px minimum, which the desk's 232px tile cannot fit two of in 390.
- `a tap above the seeker moves the playhead` pauses, then taps 10px above the 4px track with a raw touch and asserts the browser's own `currentTime` moved backwards.
- `a tap above the mute silences the player` taps 2px above the 36px button and asserts `HTMLAudioElement.muted` flips and the control renames itself to Unmute.
- `every control reaches the touch target it owes` probes 1px inside the edge of the 44x44 each control owes, on all four sides, with `document.elementFromPoint`, and asserts the drawn box is unchanged: 36x36, 40x22, 28x28.

Measured in a browser, not read off the rule, and proved load-bearing: with the row's target removed the measurement test fails on all four sides, and with the phone grid's `minmax(160px, 1fr)` put back to the desk's `232px` the gallery test fails on two items sharing a row.

`grep -c 'var(--control-touch)' apps/web/src` is 6, across the three stylesheets.

Verification: `pnpm run build`, `pnpm run lint` and the unit suites pass (`apps/web` 46 files / 466 tests, all workspaces green); `pnpm test:e2e` is 34 passed (30 on `chromium`, 4 on `phone`) in 1.6m; `impeccable detect apps/web/src` reports no findings.

Recorded by the web-client audit as item 4 of [`58-the-web-clients-unkept-contracts`](../issues/58-the-web-clients-unkept-contracts.md), whose brief and verification are kept there because that issue was written and closed in one uncommitted pass, so git holds no other copy.
