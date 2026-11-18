# 07: The harness runs only the committed fixture

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** `04` The journeys carry the fixture values, `05` The egress journeys run on the fake, `06` A gate proves the fixture before the emulator.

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
