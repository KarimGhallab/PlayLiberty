# 01: One access act produces the grant or the refusal

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

`shared/access/entry` now exports `PlaylistGrant` and `TrackGrant`. Both carry the actor and the refusal for the need, and the playlist grant carries the resolved level. A module-private brand means only `playlistGrant` and `trackGrant` can make one. The role-gated `playlistRoleEntry` and `trackRoleEntry` hand the grant to the handler after the access need and the role action pass. A denial carries the need's refusal.

`shared/access/roleRefusal` owns the route refusal send and the hidden variant. `shared/refusal` no longer imports the entry, so the cycle is gone.

Every route-facing write service takes the grant: rename, skip, sort, delete, remove track, retry, fetch whole, set cover, remove cover, grant share, revoke share, start sync and cancel sync. The read services produce the grant inside and use its refusal. The routes pass `entry.value` and no longer gate an account-blind write. The free `playlistEntry` and `trackEntry` handler forms are gone. The refusal follows the need: read, write and manage. A denied remove-track answers the write refusal, and a missing association still answers the track refusal.

The background sync and download writes stay on `trackLifecycle`, the system seam. No migrated write service takes no account.

Verification: `pnpm run build`, `pnpm run lint:check` and `pnpm run test:unit` pass. The server suite ran 587 tests, including the entry, playlist, track, cover, share and sync suites.
