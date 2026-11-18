# 05: The egress journeys run on the fake

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** `01` A fake egress agent behind the harness, `04` The journeys carry the fixture values.

## What to build

The success journey switches `02-CH-264` and asserts it becomes active. A new refused journey taps `03-US-480`, waits for the failure notice, asserts the fixed sentence `The exit refused the switch.`, and asserts the exit never becomes active. The harness stops excluding the `egress` tag, so both journeys run by default; the tag stays for manual opt-out. The comments stop claiming a real agent is required.

Both journeys assert only their own target, so they pass in either order.

## Acceptance criteria

- [ ] The success journey switches `02-CH-264` and asserts the active marker moves to it.
- [ ] The refused journey taps `03-US-480`, sees the failure notice with the fixed sentence, and asserts `03-US-480` is never active.
- [ ] The harness runs both egress journeys by default.
- [ ] The `egress` tag remains as a manual opt-out.
- [ ] The two journeys pass in either order.

## Verification

With the fixture opt-in harness and the fake agent, run the two egress journeys green. Run them in reverse order. Confirm the other journeys are unaffected.
