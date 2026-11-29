# 05: Make the shared action list role-aware

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

`playlistActionsFor` takes the role in its options and returns the pin and sync for a demo owner or write collaborator, the pin alone for a demo reader, and the unchanged member set for admin and member. `trackActionsFor` returns Copy link only for a demo, even when the caller says the row is writable. `canWritePlaylist` denies every demo write, while the new `canSyncPlaylist` keeps sync on owner and write access for every role. `syncablePlaylists` uses the sync rule, so a demo's bulk sync still sees the playlists it may sync.

The unit suite covers the demo owner, write and read matrix, the admin equals member set, the missing pin option, and the demo write share that loses cover and track curation.

Verified with the library suite (41 tests), `pnpm run build` and `pnpm run lint:check`.

See [`35-fetch-roles-from-pangolin`](../../specs/35-fetch-roles-from-pangolin.md).
