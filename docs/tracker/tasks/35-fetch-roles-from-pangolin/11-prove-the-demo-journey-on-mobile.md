# 11: Prove the demo journey on mobile

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`02`](02-read-the-role-from-pangolin.md), [`03`](03-make-pangolin-the-only-role-source.md), [`06`](06-enforce-the-demo-ceiling-on-playlists.md), [`07`](07-enforce-the-demo-ceiling-on-tracks.md), [`09`](09-gate-the-mobile-client-on-the-role.md).

## What to build

The Maestro journeys prove the demo and member behavior on Android. A demo plays, pins, copies a track link and syncs, and the blocked actions are not offered or are refused. A member keeps today's behavior. An admin keeps the egress door.

## Outcome

The mobile harness now runs one signed-in account through all three roles. `E2E_PANGOLIN_ROLES` is a role map the Pangolin fake reads per request; the harness atomically moves `dev-user` between admin, member and demo between flow groups. The clean fixture seeds `ci-demo` as demo beside `dev-user` and `ci-partner`, and the checker expects it.

- The admin group runs the existing 17 flows with the role tags excluded. The egress journeys still reach the console.
- `flows/role-member.yaml` proves the member's add row, owner menu, header sync and track removal are enabled, and no egress door exists.
- `flows/role-demo.yaml` proves the demo's account sheet names the role, create is locked, the partner's shared playlist is played, pinned, synced and its track link copied, add is locked, and the owner menu locks share, rename, cover and delete.
- `scripts/prepare-shared-playlist.mjs` seeds the partner's write-shared playlist with a stored and a failed track.
- `scripts/assert-demo-ceiling.mjs` attempts create, rename, delete, remove cover, share, add, remove, retry and fetch whole through the demo's edge identity; each must answer 403.

The harness runs every role group even if an earlier group fails, then exits with the first failing status, so a late role failure stays visible.

## Verification

- Maestro mobile suite: admin 17/17, member 1/1, demo 1/1.
- The suite passed with a cold-start prewarm present. The prewarm was then removed at the owner's request and the suite was not rerun; it only warmed the first launch and owned no role behavior.
- The demo API ceiling refused every write.
- The fixture check passes.
- `pnpm run build` and `pnpm run lint:check` pass.
