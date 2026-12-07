# 54: A sync waits for a listing slot

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** None. Can start immediately.

## What to build

The server must admit at most `LIST_CONCURRENCY` source listings at once. The setting defaults to 2 and accepts 1 to 4.

A sync run takes a listing slot before it reads its source. The route still answers `202` as soon as the run row exists. The run stays `running` and the playlist stays `syncing` while it waits. A duplicate request for the same playlist still gets `409`.

The gate is one in-process FIFO instance in the egress feature. The app builder creates it from the setting and carries it on the app context, so a test can set its size. No queue length cap and no wait timeout apply.

One seam, `withListingSlot`, is the only way a caller takes a slot. It wraps the source read at the call site, so it applies to both transports. The operation runs after the slot is granted. The sync re-checks its run inside that operation, so a run cancelled during the wait spends no listing. The existing check after the read stays, so a run cancelled during the read still writes nothing.

A slot is released when the source read returns or throws. It is held through the egress policy's recovery switch and its retry on another exit.

Each enqueue that finds every slot busy writes one info-level log line with the current queue depth. The gate must not measure or log elapsed time.

A restart drops the waiters. The existing interrupted-sync recovery marks their runs failed.

## Acceptance criteria

- [ ] Two slots admit two source reads. The third waits until one finishes.
- [ ] Waiters start in FIFO order.
- [ ] The sync route still answers `202`, and the playlist stays `syncing` while its run waits.
- [ ] A duplicate request for the same playlist still gets `409`.
- [ ] A run cancelled during the wait makes no source read.
- [ ] A run cancelled during the read writes nothing and makes no announcement.
- [ ] A source read that throws releases its slot.
- [ ] A failed read that triggers a recovery switch keeps its slot through the retry.
- [ ] `LIST_CONCURRENCY` defaults to 2, accepts 1 to 4, and rejects 0 and 5.
- [ ] A full enqueue logs one line with the depth and no elapsed time.
- [ ] The gate is one instance shared by every caller, and a test can set its size.
- [ ] A restart drops the waiters, and the interrupted-sync recovery marks their runs failed.

## Verification

```sh
pnpm --filter @playliberty/server exec vitest run src/features/egress src/features/sync
pnpm run build
pnpm run lint:check
```
