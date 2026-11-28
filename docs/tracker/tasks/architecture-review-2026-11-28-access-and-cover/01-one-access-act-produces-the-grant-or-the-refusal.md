# 01: One access act produces the grant or the refusal

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** None. Can start immediately.

## Observed

A route checks the access need and the role, then calls a write service that takes no actor account. The service writes the playlist, track, share, cover or sync run without an access decision of its own.

The same rule has three shapes. The routes call `Access.playlistRoleEntry` or `Access.trackRoleEntry`. Some services call the free `playlistEntry` or `trackEntry`. Other services trust the route gate and take no account at all. The functions that take no actor account include `deletePlaylistForAccount`, `removeTrackForAccount`, `updateSortForAccount`, `updateSkipNonMusicForAccount`, `retryTrackForAccount`, `fetchTrackWholeForAccount`, `setPlaylistCoverForAccount`, `removePlaylistCoverForAccount`, `grantShareForAccount`, `revokeShareForAccount`, `startSyncForPlaylist` and `cancelSyncForPlaylist`.

The refusal is chosen at the call site. The same denial answers the manage refusal in `listSharesForAccount` and the read refusal in the cover read. Nothing ties the need to the refusal.

Issue 65 recorded the share and sync entry points as crossing the seam. The current signatures show a route gate instead, so the earlier change did not hold.

## Expected

The access entry produces a grant for a playlist need or a track write. The grant carries the actor, the resolved level and the refusal for the need. The entry produces the grant only after the access need and the role action pass.

Every service that writes a playlist, track, share, cover or sync run takes the grant. A service cannot write without one. The grant cannot be made outside the access module.

A route sends the refusal from the entry outcome. The service does not choose a 404 for the same condition. The same denied condition answers the same refusal everywhere.

A write path with no account uses an explicit system grant. It does not bypass the seam.

The account-blind functions and the second entry shape are gone.

## Evidence

- `apps/server/src/features/shares/shareService.ts:77`: `grantShareForAccount` takes the playlist, the target account and the level. It takes no actor account. The route gate is at `apps/server/src/features/shares/routes/shareRoutes.ts:58`.
- `apps/server/src/features/playlists/playlistService.ts:422`: `deletePlaylistForAccount` takes the context and the playlist. It takes no account.
- `apps/server/src/features/sync/services/syncService/syncService.ts:122`: `startSyncForPlaylist` takes the context and the playlist. It takes no account.
- `apps/server/src/shared/access/entry/entry.ts:87`: `playlistEntry` is the service-side entry. `Access.playlistRoleEntry` is the route-side entry at line 146. The same guard is written twice.
- The deletion test: remove the route gate before `deletePlaylistForAccount` and the delete still runs.
- Issue 65's outcome says `grantShareForAccount` takes an owner entry. The current signature does not.

## Acceptance criteria

- [x] The access entry produces a playlist grant and a track grant. The grant cannot be made outside the access module.
- [x] A denied need produces the refusal that belongs to the need.
- [x] Every write service on a playlist, track, share, cover or sync run takes a grant.
- [x] A route passes the grant from the entry and no longer gates an account-blind write.
- [x] A write path with no account takes an explicit system grant.
- [x] There is one entry shape. `playlistEntry` and `trackEntry` are the implementation behind the grant, or they are gone.
- [x] The same denied condition answers the same refusal in every service.
- [x] The server suite, build and lint pass.

## Outcome

`shared/access/entry` now exports `PlaylistGrant` and `TrackGrant`. Both carry the actor and the refusal for the need, and the playlist grant carries the resolved level. A module-private brand means only `playlistGrant` and `trackGrant` can make one. The role-gated `playlistRoleEntry` and `trackRoleEntry` hand the grant to the handler after the access need and the role action pass. A denial carries the need's refusal.

`shared/access/roleRefusal` owns the route refusal send and the hidden variant. `shared/refusal` no longer imports the entry, so the cycle is gone.

Every route-facing write service takes the grant: rename, skip, sort, delete, remove track, retry, fetch whole, set cover, remove cover, grant share, revoke share, start sync and cancel sync. The read services produce the grant inside and use its refusal. The routes pass `entry.value` and no longer gate an account-blind write. The free `playlistEntry` and `trackEntry` handler forms are gone. The refusal follows the need: read, write and manage. A denied remove-track answers the write refusal, and a missing association still answers the track refusal.

The background sync and download writes stay on `trackLifecycle`, the system seam. No migrated write service takes no account.

Verification: `pnpm run build`, `pnpm run lint:check` and `pnpm run test:unit` pass. The server suite ran 587 tests, including the entry, playlist, track, cover, share and sync suites.
