# 07: The harness runs only the committed fixture

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

`mobile-journeys.sh` now always loads the committed fixture and its derived scenario before starting the server. The seed, the live package script, the values file, its ignore rule and the runner's values layer are gone; the runner requires the harness run directory and passes no `-e` values. The developer environment file is untouched, and the harness still owns only its development-local override.

`docs/ARCHITECTURE.md` no longer names the seed or the live path. CI runs `fixtures:check` after `build:e2e` and before the emulator.

Verification: no seed, live, values or opt-in symbol remains outside historical tracker records; `fixtures:check` passes; the harness and runner pass `bash -n`/`node --check`; the production build, lint and unit suites pass. No emulator was attached, so `pnpm mobile:e2e` was not executed here.
