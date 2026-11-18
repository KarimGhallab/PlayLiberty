# 04: The journeys carry the fixture values

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** `02` The clean instance fixture and its loader, `03` The fixture derives its source scenario.

## What to build

Every journey reads its fixture values literally instead of from an environment file. The literal map:

| former variable  | literal                                            |
| ---------------- | -------------------------------------------------- |
| `OWNED_PLAYLIST` | `CI Jazz`                                          |
| `SHARE_ACCOUNT`  | `CI Partner`                                       |
| `PIN_PLAYLIST`   | `CI Rest`                                          |
| `SOURCE_URL`     | `https://www.youtube.com/playlist?list=CImobAdd01` |
| `VIDEO_URL`      | `https://www.youtube.com/watch?v=cimobvid01`       |
| `VIDEO_TITLE`    | `Freddie Freeloader`                               |
| `PLAYLIST_ID`    | `f0000000-0000-4000-8000-000000000101`             |
| `TRACK_ID`       | `f0000000-0000-4000-8000-000000000202`             |
| `TRACK_TITLE`    | `Kind Of Blue`                                     |
| `EGRESS_STANDBY` | `02-CH-264`                                        |

`gallery-pin` keeps the second-rest-card tap and adds an assertion that the pinned card is `CI Rest`, so a wrong target fails on the device. `gallery-add` is named and commented for the re-sync guarantee and keeps the syncing assertion. The device-only journeys carry the same literals.

The harness gains a temporary opt-in path, `E2E_FIXTURE=1`, that loads the committed fixture instead of seeding and sources no values file. The default harness path is unchanged in this ticket.

## Acceptance criteria

- [ ] No `${...}` placeholder remains in either flow directory.
- [ ] With `E2E_FIXTURE=1`, the main journeys run green against the fixture and the harness does not seed or source a values file.
- [ ] `gallery-pin` asserts the pinned card is `CI Rest`.
- [ ] `gallery-add` states the re-sync guarantee and keeps its syncing assertion.
- [ ] The device-only journeys use the same literals.
- [ ] The default harness path still seeds and still runs the main journeys green.

## Verification

With a device attached, run the harness with `E2E_FIXTURE=1` and the main journeys green. Search both flow directories for `${` and find nothing. Run the default harness once and confirm its main journeys still pass.
