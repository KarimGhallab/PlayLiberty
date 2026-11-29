# 04: One view model for the Playlist detail screen

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** None. Can start immediately.

## Outcome

`apps/mobile/src/views/playlist/playlistView/playlistView.ts` is the one view model. `playlistViewFor` returns the resolved Role, the header actions, the track actions, the Sync state, the Queue state and the rows. Smaller named views (`playlistHeaderActionsFor`, `playlistTrackActionsFor`, `playlistSyncFor`, `playlistQueueFor`, `playlistRowsFor`) serve the gallery and the detail's early row read.

The view model owns the Role fallback (`Demo`), the allowed plus locked action merge, the Sync predicate and the queue ordering. `PlaylistDetail` and `PlaylistGallery` both consume it. `canStartSync` is the one startable-sync predicate, and the package's `syncablePlaylists` uses it too.

The page-level action module and the sheet scroller rule are unchanged. The view model has 14 tests for the Role fallback, the action merge, the Sync states, the queue view and the row order.

Verification: `pnpm run build`, `pnpm run lint:check` and `pnpm run test:unit` pass. The targeted detail, gallery and view-model suites ran 170 tests, and the mobile suite ran 587. No device smoke ran; the headless suites are the proof here.
