# 06: A gate proves the fixture before the emulator

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** `02` The clean instance fixture and its loader, `03` The fixture derives its source scenario, `04` The journeys carry the fixture values, `05` The egress journeys run on the fake.

## Outcome

`apps/server/src/app/testing/e2eFixture/checkFixture/checkFixture.ts` loads the fixture into a temporary database, runs migrations, replays the rows, and asserts the independent contract: accounts and roles, playlists and providers, tracks and states, associations, empty forbidden tables, stored media paths and files, the rest order under the server's `Intl.Collator('en', { sensitivity: 'base' })`, and the derived scenario's sources, entries, failed download, long audio and 1500 ms delay. It also checks both flow directories for the contract literals and for stray `${...}` placeholders.

The checker is `pnpm run fixtures:check` (server package script behind a root alias). CI runs it in the mobile e2e job after `build:e2e` and before the emulator boots.

Verification: `fixtures:check` passes on the committed fixture. Eleven checker tests cover a pass, missing account, wrong role, missing media mapping, unmaterializable path, rest order, scenario source, foreign key, forbidden egress row, missing flow literal and placeholder. Mutating each named contract produces the expected error.

## What to build

A checker proves the fixture, the derived artifacts and the flow literals before an emulator boots. It runs on a temporary database: applies migrations, replays the rows, checks foreign keys, and asserts the acceptance contract. It fails when a role row is missing or wrong, when a token, share, pin or egress row is present, when a stored track has no media mapping, when the scenario derivation fails, when the rest order under the server's name collator does not put `CI Rest` at index 1, or when any contract literal is missing from either flow directory.

The checker is a package script and a CI step that runs after the e2e build and before the emulator.

## Acceptance criteria

- [ ] The checker replays the fixture and fails on a non-empty foreign key check.
- [ ] It fails on a missing or wrong account, playlist or track contract row.
- [ ] It fails on a forbidden token, share, pin or egress row.
- [ ] It fails when a stored audio or thumbnail path has no base fixture.
- [ ] It fails when the derived scenario is incomplete or the rest order puts `CI Rest` anywhere but index 1.
- [ ] It fails when any contract literal is missing from either flow directory.
- [ ] It passes on the committed fixture.
- [ ] CI runs it after the e2e build and before the emulator.

## Verification

Run the checker and see it pass. Mutate one contract row, one media path, the rest order and one flow literal; each produces a clear failure. Restore and pass. Inspect the CI job step order.
