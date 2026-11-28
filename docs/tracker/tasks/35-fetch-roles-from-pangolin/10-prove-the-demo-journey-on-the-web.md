# 10: Prove the demo journey on the web

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`02`](02-read-the-role-from-pangolin.md), [`03`](03-make-pangolin-the-only-role-source.md), [`06`](06-enforce-the-demo-ceiling-on-playlists.md), [`07`](07-enforce-the-demo-ceiling-on-tracks.md), [`08`](08-gate-the-web-client-on-the-role.md).

## What to build

The Playwright journeys prove the demo, member and admin behavior end to end. A demo plays, pins, copies a track link and syncs, and the blocked actions are not offered or are refused. A member keeps today's behavior. An admin keeps the egress door.

## Outcome

`e2e/web/tests/roles.spec.ts` adds the three role journeys. Each role reaches the dev edge through its own `Remote-*` identity headers:

- The demo (`ci-demo`) opens the partner's shared playlist, plays its stored track, pins it, copies the track link and starts a sync. The create control and add row are disabled with their reasons, the cover row is locked, and the failed track keeps Retry, Fetch whole and Remove disabled beside Copy. The header shows the plain `Demo` label. The same identity is refused with 403 or the access-hiding 404 for create, rename, delete, remove cover, share, add track, remove track, retry and fetch whole.
- The member (`ci-partner`) creates a playlist, sees the whole owner menu enabled, renames it, removes its track and sees no egress door.
- The admin (`dev-user`) follows the `VPN settings` door to the egress screen.

The Pangolin fake maps `dev-user` to admin, `ci-partner` to member and `ci-demo` to demo. The clean fixture seeds the same three accounts, and its checker requires them.

## Verification

- Web role journeys: 3 passed.
- Full Playwright web suite: 50 passed.
- `pnpm run test:e2e:typecheck` passes.
- The fixture check passes.
