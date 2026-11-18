# 02: The clean instance fixture and its loader

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** None. Can start immediately.

## Outcome

The data-only fixture is `apps/server/src/app/testing/e2eFixture/cleanInstance.ts`: two accounts, three playlists, nine tracks and eight associations, all at fixed timestamps. The failed `Blue Train` row has no media paths and the fake's transient `unknown` failure.

`loadCleanInstance.ts` resets the database and media root, runs the real migrations, replays the rows with foreign keys off, requires an empty `foreign_key_check`, and copies the long audio and thumbnail fixtures for every non-null path. Its CLI takes `--database` and `--media`, and `build:e2e` compiles it beside the fake media.

Verification: the loader tests cover the contract rows, empty foreign keys, absent forbidden rows, media presence, reset, two-directory determinism and a path with no base fixture. A harness boot on a loaded instance returned the three playlists, `CI Jazz` returned its five tracks, and `Kind Of Blue` streamed as `audio/mp4`.

## What to build

A committed fixture builds a clean instance, and a loader materializes it, so the app browses and plays a known library with no seed, no dev database and no hand source. The fixture is data only. The loader creates the database, runs the real migrations, replays the rows with foreign keys off, checks them, and materializes the media tree from the fake adapter's committed base files. A reset rebuilds the same instance for a long-lived local run.

The fixture contract:

Accounts: `dev-user` (`Dev User`, `dev@playliberty.local`, admin, `f0000000-0000-4000-8000-000000000001`) and `ci-partner` (`CI Partner`, `ci-partner@playliberty.test`, user, `f0000000-0000-4000-8000-000000000002`).

Playlists, all owned by `dev-user`, provider `youtube`, idle sync status, skip non-music true, `track_count` matching the associations:

| id                                     | name        | source id     | tracks |
| -------------------------------------- | ----------- | ------------- | ------ |
| `f0000000-0000-4000-8000-000000000101` | `CI Jazz`   | `CImobJazz01` | 5      |
| `f0000000-0000-4000-8000-000000000102` | `CI Rest`   | `CImobRest01` | 2      |
| `f0000000-0000-4000-8000-000000000103` | `CI Source` | `CImobAdd01`  | 1      |

Tracks, in playlist order:

| id                                     | video id     | title              | seconds | state  | playlist  |
| -------------------------------------- | ------------ | ------------------ | ------- | ------ | --------- |
| `f0000000-0000-4000-8000-000000000201` | `cimobjaz01` | So What            | 545     | stored | CI Jazz   |
| `f0000000-0000-4000-8000-000000000202` | `cimobjaz02` | Kind Of Blue       | 420     | stored | CI Jazz   |
| `f0000000-0000-4000-8000-000000000203` | `cimobjaz03` | Blue In Green      | 337     | stored | CI Jazz   |
| `f0000000-0000-4000-8000-000000000204` | `cimobjaz04` | All Blues          | 690     | stored | CI Jazz   |
| `f0000000-0000-4000-8000-000000000205` | `cimobjaz05` | Blue Train         | 640     | failed | CI Jazz   |
| `f0000000-0000-4000-8000-000000000206` | `cimobres01` | Naima              | 290     | stored | CI Rest   |
| `f0000000-0000-4000-8000-000000000207` | `cimobres02` | Equinox            | 400     | stored | CI Rest   |
| `f0000000-0000-4000-8000-000000000208` | `cimobadd01` | Maiden Voyage      | 480     | stored | CI Source |
| `f0000000-0000-4000-8000-000000000209` | `cimobvid01` | Freddie Freeloader | 590     | stored | none      |

Every stored track carries an audio path under `media/` and a thumbnail path under `thumbnails/`. The failed track has no audio path and keeps the transient download failure kind the fake produces. The unassociated video is the add-track source and appears in no playlist. Timestamps are fixed ISO strings. The fixture writes no pins, shares, egress rows, tokens, refresh families or sync runs.

Media materialization: for every non-null audio path copy the committed long audio fixture; for every non-null thumbnail path copy the committed thumbnail fixture; skip null paths; fail if a path has no base fixture. The materialized tree is a run artifact, not committed.

## Acceptance criteria

- [ ] The loader builds a fresh database and media root from the committed rows, applies the real migrations, replays the rows with foreign keys off, and leaves `foreign_key_check` empty.
- [ ] The server boots on the loaded database and media root; the library read returns the three playlists and nine tracks for `dev-user`; a stored track streams.
- [ ] The media tree holds a file for every stored audio and thumbnail path and none for the failed track.
- [ ] The reset rebuilds the same instance from scratch.
- [ ] Two loads into different directories produce the same rows and media layout.

## Verification

Run the loader into a temporary directory, boot the e2e server with the run database, media root and harness flag, read the playlists and tracks as `dev-user`, and stream one stored track. Inspect the database and media tree for the contract rows, the failed row, the unassociated video and the absent forbidden rows. Run the reset and compare.
