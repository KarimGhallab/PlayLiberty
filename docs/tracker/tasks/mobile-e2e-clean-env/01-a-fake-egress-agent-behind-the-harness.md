# 01: A fake egress agent behind the harness

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

`apps/server/src/app/testing/e2eEgressAgent/e2eEgressAgent.ts` serves the egress console in process. It lists `01-FR-634`, `02-CH-264` and `03-US-480`, boots with `01-FR-634` active, switches `02-CH-264` to a fresh exit address, and refuses `03-US-480` with `The exit refused the switch.`, leaving the active marker on the previous exit and the agent reachable. The internal apply primitive succeeds for every pool name.

`main.ts` creates it only when the runtime is `test` and the harness flag is set, and `tsconfig.build.json` excludes `src/app/testing/**`, so the production build carries no fake and still creates the real client.
