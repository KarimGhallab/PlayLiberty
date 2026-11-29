# 02: One cover chain for every player surface

**Status:** resolved
**Labels:** `bug`, `ready-for-agent`

## Outcome

`selectPlayerCover` is the one player chain in `@playliberty/ui-foundation`: the playlist's custom cover, then its cover track, then the playing track's thumbnail, then the sleeve. It returns the level and the custom version. `nextPlayerCoverFailure` records the failed level, and `playerCoverKey` resets the chain on a new track, thumbnail or playlist cover.

The mobile bar's `coverFields` and `coverAddress` call the selector and walk the failure. The Android notification's `artworkFor` calls the selector. The web `usePlayerBarCover` returns the source and the error handler, and the web bar draws them. The playlist card and the detail header keep their chain.

Verification: `pnpm run build` (including the mobile type check), `pnpm run lint:check` and `pnpm run test:unit` pass. The package cover tests ran 17 cases. The mobile bar and notification tests assert the custom cover before the track thumbnail.
