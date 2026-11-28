# 02: One cover chain for every player surface

**Status:** resolved
**Labels:** `bug`, `ready-for-agent`
**Blocked by:** None. Can start immediately.

## Observed

The player surfaces read the cover chain in different orders. The mobile bar cover prefers the playlist's custom cover, then its cover track, then the playing track's thumbnail. The Android notification prefers the playing track's thumbnail, then the custom cover, then the cover track. The web bar cover matches the mobile bar cover.

The shared playlist chain in `@playliberty/ui-foundation` stops at the sleeve and has no playing-track level. Every player surface bypasses it and states its own order.

The comment on the notification state says the notification and the bar cannot disagree. They do. A track with a stored thumbnail and a playlist with a custom cover shows the custom cover on the bar and the track thumbnail in the notification.

## Expected

Every player surface reads one chain: the playlist's custom cover, then its cover track, then the playing track's thumbnail, then the sleeve.

The chain is one selector in `@playliberty/ui-foundation`, beside the playlist cover chain. The selector takes the failure level and returns the next image.

Each client maps the chosen level to an address. The web uses a URL. The mobile uses a credentialed address.

The mobile bar cover, the Android notification artwork and the web bar cover call the selector. No surface states the order again.

The playlist card and the detail header keep their current chain.

## Evidence

- `apps/mobile/src/player/PlayerBar/PlayerBar.tsx:194`: `coverSource` prefers the custom cover, then the cover track, then the current track.
- `apps/mobile/src/player/backgroundPlayback/backgroundPlaybackState/backgroundPlaybackState.ts:49`: `artworkFor` prefers the current track, then the custom cover, then the cover track.
- `apps/web/src/shared/player/PlayerBar/usePlayerBarCover.ts:11`: `coverOf` prefers the custom cover, then the cover track, then the current track.
- `packages/ui-foundation/src/coverChain/coverChain.ts:26`: `selectPlaylistCover` prefers the custom cover, then the cover track, then the sleeve. It has no playing-track level.
- `backgroundPlaybackState.ts:92`: the comment says the notification and the lock screen cannot disagree with the bar.

## Acceptance criteria

- [x] One selector decides the player cover level: custom cover, cover track, playing track, sleeve.
- [x] The selector takes the failure level and falls to the next level.
- [x] The mobile bar cover, the Android notification artwork and the web bar cover call the selector.
- [x] The bar and the notification choose the same level for the same track and playlist when no image has failed.
- [x] A new track resets the failure.
- [x] The playlist card and the detail header keep their current chain.
- [x] The mobile and web suites, the mobile type check, build and lint pass.

## Outcome

`selectPlayerCover` is the one player chain in `@playliberty/ui-foundation`: the playlist's custom cover, then its cover track, then the playing track's thumbnail, then the sleeve. It returns the level and the custom version. `nextPlayerCoverFailure` records the failed level, and `playerCoverKey` resets the chain on a new track, thumbnail or playlist cover.

The mobile bar's `coverFields` and `coverAddress` call the selector and walk the failure. The Android notification's `artworkFor` calls the selector. The web `usePlayerBarCover` returns the source and the error handler, and the web bar draws them. The playlist card and the detail header keep their chain.

Verification: `pnpm run build` (including the mobile type check), `pnpm run lint:check` and `pnpm run test:unit` pass. The package cover tests ran 17 cases. The mobile bar and notification tests assert the custom cover before the track thumbnail.
