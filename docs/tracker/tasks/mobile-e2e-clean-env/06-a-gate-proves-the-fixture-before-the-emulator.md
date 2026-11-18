# 06: A gate proves the fixture before the emulator

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** `02` The clean instance fixture and its loader, `03` The fixture derives its source scenario, `04` The journeys carry the fixture values, `05` The egress journeys run on the fake.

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
