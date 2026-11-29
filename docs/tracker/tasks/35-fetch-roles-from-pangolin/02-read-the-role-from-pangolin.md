# 02: Read the role from Pangolin on `/me`

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

`IPangolinClient` gained `readOrgUser`; `PangolinClient` calls
`GET {PANGOLIN_API_URL}/org/{PANGOLIN_ORG_ID}/user/{Remote-User-Id}` with the bearer key and a three-second timeout, validates `data.roles`, and refuses a missing array, a non-2xx answer or a timeout. `LocalPangolinClient` answers `DEV_USER_ROLE` (default admin) for a development process without Pangolin.

The account feature owns the mapping and the guard. `roleFromOrgUser` makes an `Admin` with `isAdmin: true` admin, a `Member` member, a `Demo` demo, and everything else a demo; two known roles throw and the request answers 503. `resolveRequestRole` is the only caller of the read, audits a missing id or failed read, and answers 503 `role_source_unavailable`. `GET /me` uses it, writes the last observed role only when the value changes, and audits one `role_assigned` line per change. `PANGOLIN_API_URL`, `PANGOLIN_API_KEY` and `PANGOLIN_ORG_ID` are one group, required in production; `PANGOLIN_RESOURCE_ID` is the optional mobile switch. The build command writes the new secret keys and the org id, and the quadlet reads them.

Verified with the server suite, `pnpm run build`, `pnpm run lint:check`, the web E2E suite (47 journeys), and a manual `/me` check under the local reader for all three roles.

See [`35-fetch-roles-from-pangolin`](../../specs/35-fetch-roles-from-pangolin.md).
