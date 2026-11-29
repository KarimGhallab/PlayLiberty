# 06: A gate proves the fixture before the emulator

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

`apps/server/src/app/testing/e2eFixture/checkFixture/checkFixture.ts` loads the fixture into a temporary database, runs migrations, replays the rows, and asserts the independent contract: accounts and roles, playlists and providers, tracks and states, associations, empty forbidden tables, stored media paths and files, the rest order under the server's `Intl.Collator('en', { sensitivity: 'base' })`, and the derived scenario's sources, entries, failed download, long audio and 1500 ms delay. It also checks both flow directories for the contract literals and for stray `${...}` placeholders.

The checker is `pnpm run fixtures:check` (server package script behind a root alias). CI runs it in the mobile e2e job after `build:e2e` and before the emulator boots.

Verification: `fixtures:check` passes on the committed fixture. Eleven checker tests cover a pass, missing account, wrong role, missing media mapping, unmaterializable path, rest order, scenario source, foreign key, forbidden egress row, missing flow literal and placeholder. Mutating each named contract produces the expected error.
