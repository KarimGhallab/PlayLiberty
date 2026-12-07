# 55: A batch add waits for the same listing slot

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`54`](54-a-sync-waits-for-a-listing-slot.md)

## What to build

The batch add must take a slot from the same gate as the sync before it reads the source for a new video. When the gate is full, the add waits, then reads. The cap counts the sync and the batch add together.

An add with no writable playlist in the request still reads nothing.

## Acceptance criteria

- [ ] The batch add uses the same gate instance as the sync.
- [ ] With the gate full by sync reads, a batch add waits and then reads the source.
- [ ] An add with no writable playlist makes no source read.
- [ ] The cap holds across the sync and the batch add together.

## Verification

```sh
pnpm --filter @playliberty/server exec vitest run src/features/tracks src/features/sync
pnpm run build
pnpm run lint:check
```
