# 03: Make the Pangolin role the only role source

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

The egress read, switch and check routes call `resolveRequestRole`; a role read failure answers 503 before the agent is touched. The identity hook no longer sets a role, `AuthAccount` no longer carries one, and no authorization path reads the stored column. The environment admin list, its Podman secret and its build flags are gone from the server, the build command, the quadlet, the dev compose file and the architecture record. A member or demo still gets the not-found body.

The test harness injects a role source; the E2E Pangolin fake maps `dev-user` to admin and `ci-partner` to member. Verified with the server suite, `pnpm run build`, `pnpm run lint:check`, the web E2E suite (47 journeys), and a manual `/egress` check that answered 200 for admin and 404 for member and demo.

See [`35-fetch-roles-from-pangolin`](../../specs/35-fetch-roles-from-pangolin.md).
