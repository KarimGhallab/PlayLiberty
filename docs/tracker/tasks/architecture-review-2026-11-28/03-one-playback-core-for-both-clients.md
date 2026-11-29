# 03: One playback core for both clients

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [02](02-one-player-module-owns-playback-state.md)

## Outcome

`@playliberty/player` now owns the queue and the playhead: the state, the reducer, the selectors, the restore, the seek mailbox, `shouldApplySeek` and the `PlaybackTransport` port. The transition tests moved to the package, which runs 49 tests.

Both stores are wrappers around the core. The web store keeps persistence, volume and mute. The mobile store keeps the playlist metadata, the failure notice and the background notice. The web `PlayerAudio` and the mobile `usePlaybackAudio` each implement the transport port. The web resume target stays on `loadedmetadata`, and the mobile background service stays in its adapter.

The duplicated store helpers and the mirrored transition tests are deleted. Each client keeps only its own adapter behaviour.

Verification: `pnpm run build`, `pnpm run lint:check`, and `pnpm run test:unit` pass. The suites ran web 593, mobile 568, server 587 and package 49.
