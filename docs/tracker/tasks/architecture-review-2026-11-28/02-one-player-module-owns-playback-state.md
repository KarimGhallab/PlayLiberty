# 02: One player module owns playback state

**Status:** resolved
**Labels:** `bug`, `ready-for-agent`
**Blocked by:** None. Can start immediately.

## Outcome

`apps/mobile/src/player/playback/playback.ts` is the one playback module. It embeds the shared queue and playhead core, owns the playlist metadata and the notices, and exposes `beginScrub` and `endScrub` so the bar does not read store internals.

`usePlaybackAudio` is the expo adapter. It implements `PlaybackTransport` and holds the playhead still while a seek promise settles, so a stale status tick cannot replace the chosen target. The background service calls the same playback interface for its commands. It is a control adapter, not a second audio transport.

The old `playerStore` and `usePlayerAudio` modules are deleted. The duplicate position bound is gone. The bar, the background controls and diagnostics read the same snapshot.

Verification: `pnpm run mobile:typecheck`, `pnpm run build`, `pnpm run lint:check`, and the mobile suite pass. The mobile suite ran 568 tests, including the stale-tick seek test at the Playback interface.
