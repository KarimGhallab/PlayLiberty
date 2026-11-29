# 02: The clean instance fixture and its loader

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

The data-only fixture is `apps/server/src/app/testing/e2eFixture/cleanInstance.ts`: two accounts, three playlists, nine tracks and eight associations, all at fixed timestamps. The failed `Blue Train` row has no media paths and the fake's transient `unknown` failure.

`loadCleanInstance.ts` resets the database and media root, runs the real migrations, replays the rows with foreign keys off, requires an empty `foreign_key_check`, and copies the long audio and thumbnail fixtures for every non-null path. Its CLI takes `--database` and `--media`, and `build:e2e` compiles it beside the fake media.

Verification: the loader tests cover the contract rows, empty foreign keys, absent forbidden rows, media presence, reset, two-directory determinism and a path with no base fixture. A harness boot on a loaded instance returned the three playlists, `CI Jazz` returned its five tracks, and `Kind Of Blue` streamed as `audio/mp4`.
