# 01: A fake egress agent behind the harness

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** None. Can start immediately.

## What to build

The harness boots with an in-process egress agent instead of the host's Unix-socket agent, so the operator's egress console works offline. The fake presents three exits. `01-FR-634` is active at boot. `02-CH-264` switches successfully and reports a fresh exit address. `03-US-480` refuses the switch with the fixed sentence `The exit refused the switch.` The read reports the agent reachable, a successful switch moves the active marker, and a refused switch leaves the previous marker and gives the page a failure detail.

Only the test harness selects the fake. A production boot keeps the real client, and the production build contains no fake module. The internal apply primitive succeeds for every pool name so a failed download's rotation cannot break the fake; the list and fetch methods are unused by the console and may refuse.

## Acceptance criteria

- [ ] With the harness booted as an admin, the egress read lists `01-FR-634`, `02-CH-264` and `03-US-480`, reports the agent reachable, and marks `01-FR-634` active.
- [ ] Switching `02-CH-264` returns check facts, marks it active, and demotes `01-FR-634`.
- [ ] Switching `03-US-480` answers the fixed sentence, leaves the active exit unchanged, and the agent stays reachable.
- [ ] The internal apply primitive succeeds for any of the three exits.
- [ ] The production build contains no fake agent and still creates the real client.

## Verification

Boot the e2e server with the harness flag and an admin account; call the egress read, then switch `02-CH-264`, then switch `03-US-480`. Assert the active exit, the refusal detail and the reachable flag. Run the server production build and confirm the test-only module is absent.
