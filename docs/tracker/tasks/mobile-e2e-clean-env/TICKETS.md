# The committed mobile e2e environment

**Source:** the clean-env design conversation, 16 November 2026.
**State:** `ready-for-agent`.

The mobile suite runs only against a committed fixture. The seed, the live runner and the values file are removed. The fixture is a hand-maintained data file; the loader builds the database, the media tree and the derived scenario; the checker gates the whole set before an emulator boots.

| Ticket                                                                                                    | State           | Blocked by     | Blocks     |
| --------------------------------------------------------------------------------------------------------- | --------------- | -------------- | ---------- |
| [`01`](01-a-fake-egress-agent-behind-the-harness.md) A fake egress agent behind the harness               | ready-for-agent | none           | 05         |
| [`02`](02-the-clean-instance-fixture-and-its-loader.md) The clean instance fixture and its loader         | ready-for-agent | none           | 03, 04, 06 |
| [`03`](03-the-fixture-derives-its-source-scenario.md) The fixture derives its source scenario             | ready-for-agent | 02             | 04, 06     |
| [`04`](04-the-journeys-carry-the-fixture-values.md) The journeys carry the fixture values                 | ready-for-agent | 02, 03         | 05, 06, 07 |
| [`05`](05-the-egress-journeys-run-on-the-fake.md) The egress journeys run on the fake                     | ready-for-agent | 01, 04         | 06, 07     |
| [`06`](06-a-gate-proves-the-fixture-before-the-emulator.md) A gate proves the fixture before the emulator | ready-for-agent | 02, 03, 04, 05 | 07         |
| [`07`](07-the-harness-runs-only-the-committed-fixture.md) The harness runs only the committed fixture     | ready-for-agent | 04, 05, 06     | none       |

Work the frontier: start `01` and `02`; then `03`; then `04`; then `05`; then `06`; then `07`. The edges are direct. `07` is the only ticket that changes the default harness path.
