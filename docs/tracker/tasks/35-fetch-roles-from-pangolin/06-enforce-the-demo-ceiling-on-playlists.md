# 06: Enforce the demo ceiling on playlists

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

The demo ceiling lives in `shared/access/roleCeiling.ts`. `roleAllows` owns the matrix, and the access-first helpers answer a role denial only after the playlist access check, so a playlist a demo cannot see still answers not-found. The routes use the fresh role from `resolveRequestRole` and the shared `sendForbidden`, whose detail names the role.

A demo is refused on create including the pasted source, rename, delete, set and remove cover, grant and revoke share, skip setting, sort, and track removal, with 403 and no row change. A demo may sync an owned playlist and a write-shared playlist, while a read share still answers not-found. Member and admin behavior is unchanged. The demo tests prove the refusals leave the playlist, cover, share count and association untouched.

Verified with the server suite (569 tests), `pnpm run build`, `pnpm run lint:check`, and the web E2E suite (47 journeys).

See [`35-fetch-roles-from-pangolin`](../../specs/35-fetch-roles-from-pangolin.md).
