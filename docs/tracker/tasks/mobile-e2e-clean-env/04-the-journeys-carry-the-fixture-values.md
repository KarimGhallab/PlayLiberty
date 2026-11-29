# 04: The journeys carry the fixture values

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

Every flow in `flows/` and `flows-device/` now carries the fixture values literally; no `${...}` placeholder remains. `gallery-pin` keeps the second-rest-card tap and asserts the pinned card contains `CI Rest`. `gallery-add` is named and commented for the existing-playlist re-sync and keeps the syncing assertion. `detail-remove-undo` targets the fixture's `So What` row instead of copying its title.

The harness accepts `E2E_FIXTURE=1`: it runs the loader before the server starts, skips the seed and `env.sh`, and the Maestro runner skips `.env.e2e`. The default path still seeds and sources the values file.

Verification: both flow directories have no placeholders, the harness and runner pass `bash -n`/`node --check`, and the loader and fake tests pass. No emulator was attached, so the device journey run was not executed.
