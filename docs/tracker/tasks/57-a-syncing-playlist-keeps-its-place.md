# 57: A syncing playlist keeps its place in the gallery

**Status:** done
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** none

## Target

Both clients draw one Pinned group and one rest group. A pinned playlist stays in the pinned row while it syncs. An unpinned playlist stays in the rest at its name position while it syncs. Sync state never decides a group, a position, or a heading.

The server stops promoting an unpinned first-sync playlist. The list sorts pins first, then name order. A sync that starts or ends leaves the row's position unchanged.

The existing state line is the only sync indicator: `usePlaylistHeader.tsx` for the web tile and card, and `PlaylistCard.tsx` for the mobile card. The mobile card's accessible name already carries the state. No new badge, animation, landmark, or live region is added.

## Change

- `apps/server/src/features/playlists/playlistService.ts`: remove the first-sync rank from `groupRank`. Rank a pin first and every other playlist second, then sort by name. Update the comment.
- `apps/server/src/features/playlists/routes/playlistRoutes.test.ts`: change the test that expects `PLstillrunning` to lead the rest. It must expect name order: `Pinned`, `Alpha`, `PLstillrunning`, `Zebra`.
- `packages/library/src/sync/librarySync/librarySync.ts`: `PlaylistGroups` keeps `pinned` and `rest`. `groupPlaylists` puts every pinned item in `pinned` and every unpinned item in `rest`, in read order. Remove the `syncing` member.
- `apps/web/src/views/library/LibraryPage/LibraryPage.tsx`: remove `syncingHeadingId` and the `syncing` group entry. The page draws the Pinned section and the rest list.
- `apps/mobile/src/views/library/PlaylistGallery/PlaylistGallery.tsx`: remove the `syncing` heading row and branch. The pinned row stays the list header, and the rest cards follow. Keep the `SYNCING_HOLD_MS` overlay for a just-created card.
- `packages/i18n/src/en.ts` and `fr.ts`: remove `library.syncing`. Keep `library.syncingAll` and `syncState.syncing`.
- Update `apps/web/src/views/library/LibraryPage/LibraryPage.test.tsx`:
  - The running first sync draws in its read position, not in a region.
  - A status change from `syncing` to `idle` leaves the row in place.
  - The new playlist is visible with its state line.
  - The bulk-sync wait uses the `Syncing` state lines, not a heading.
  - Remove the `Syncing` region assertions.
- Update `apps/mobile/src/views/library/PlaylistGallery/PlaylistGallery.test.tsx`:
  - The card order is pinned, then the rest in read order, with no `Syncing` header.
  - A pinned syncing card stays in the pinned row and does not duplicate.
  - Remove the `Syncing` header assertions.
- `e2e/mobile/flows/gallery-add.yaml`: wait for the card's `Syncing` text instead of `gallery-heading-syncing`. Update the comment.
- No special placement for a just-added playlist. Its name decides its position.

## Verification

Run the tests that own the changed behavior:

- `pnpm --filter @playliberty/server exec vitest run src/features/playlists/routes/playlistRoutes.test.ts`
- `pnpm --filter @playliberty/library exec vitest run src/sync/librarySync/librarySync.test.ts`
- `pnpm --filter @playliberty/web exec vitest run src/views/library/LibraryPage/LibraryPage.test.tsx`
- `pnpm --filter @playliberty/mobile exec jest src/views/library/PlaylistGallery/PlaylistGallery.test.tsx`
- `pnpm --filter @playliberty/i18n test`
- `pnpm mobile:e2e` for the updated `gallery-add` flow.
- `pnpm run build`
- `pnpm run lint:check`

The web sync e2e in `e2e/web/tests/sync.spec.ts` keeps its `Syncing` assertion because the state line still renders the word. `pnpm test:e2e:web` proves it when the web e2e suite runs.
