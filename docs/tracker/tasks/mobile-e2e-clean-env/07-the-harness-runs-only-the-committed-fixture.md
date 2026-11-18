# 07: The harness runs only the committed fixture

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** `04` The journeys carry the fixture values, `05` The egress journeys run on the fake, `06` A gate proves the fixture before the emulator.

## Outcome

`mobile-journeys.sh` now always loads the committed fixture and its derived scenario before starting the server. The seed, the live package script, the values file, its ignore rule and the runner's values layer are gone; the runner requires the harness run directory and passes no `-e` values. The developer environment file is untouched, and the harness still owns only its development-local override.

`docs/ARCHITECTURE.md` no longer names the seed or the live path. CI runs `fixtures:check` after `build:e2e` and before the emulator.

Verification: no seed, live, values or opt-in symbol remains outside historical tracker records; `fixtures:check` passes; the harness and runner pass `bash -n`/`node --check`; the production build, lint and unit suites pass. No emulator was attached, so `pnpm mobile:e2e` was not executed here.

## What to build

The fixture becomes the only harness path. The opt-in branch is removed, the seed is deleted, the live runner and its scripts are deleted, the values file and its layer in the Maestro runner are deleted, and the harness no longer sources a values file or calls a seed. The developer environment file stays untouched; the harness continues to own its development-local override.

The architecture note that names the seed and the live path is updated. The CI e2e job runs the checker and then the full journey suite on the emulator.

## Acceptance criteria

- [ ] `pnpm mobile:e2e` from a clean checkout loads the committed fixture and runs the full journey suite without a seed, a live mode, a values file or a hand-written scenario.
- [ ] The seed script, the live scripts, the values file references, the values layer, the seed call, the values-file source and the transition opt-in are gone.
- [ ] No flow, harness or tracked file references a removed path.
- [ ] The developer environment file is untouched.
- [ ] The architecture note no longer names the seed or the live path.
- [ ] `fixtures:check` passes and the CI e2e job passes.

## Verification

Run `pnpm mobile:e2e` on an emulator. Run `fixtures:check`. Search for the removed symbols and the removed files; find nothing. Run the production build and the lint check. Confirm the CI job passes.
