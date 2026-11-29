# 10: Prove the demo journey on the web

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

`e2e/web/tests/roles.spec.ts` adds the three role journeys. Each role reaches the dev edge through its own `Remote-*` identity headers:

- The demo (`ci-demo`) opens the partner's shared playlist, plays its stored track, pins it, copies the track link and starts a sync. The create control and add row are disabled with their reasons, the cover row is locked, and the failed track keeps Retry, Fetch whole and Remove disabled beside Copy. The header shows the plain `Demo` label. The same identity is refused with 403 or the access-hiding 404 for create, rename, delete, remove cover, share, add track, remove track, retry and fetch whole.
- The member (`ci-partner`) creates a playlist, sees the whole owner menu enabled, renames it, removes its track and sees no egress door.
- The admin (`dev-user`) follows the `VPN settings` door to the egress screen.

The Pangolin fake maps `dev-user` to admin, `ci-partner` to member and `ci-demo` to demo. The clean fixture seeds the same three accounts, and its checker requires them.
