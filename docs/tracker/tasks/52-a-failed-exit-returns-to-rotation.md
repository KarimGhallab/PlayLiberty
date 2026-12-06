# 52: A failed exit returns to rotation

**Status:** ready-for-agent
**Labels:** `bug`, `ready-for-agent`
**Source:** [A failed exit is never retried](../issues/124-a-failed-exit-is-never-retried.md)
**Blocked by:** None. Can start immediately.

## Observed

`nextConfig` walks the config rows in name order and accepts only rows whose status is not `failed` and whose endpoint is present. When every row is failed, the derived circuit is open. `downloadTrack` refuses before asking an exit. The listing recovery path is allowed to run while the circuit is open, but it records the failure and then throws `EgressCircuitOpenError` before it reaches `nextConfig`, so it cannot rotate to another row either.

A failed row therefore returns to service only through the manual switch action, whose check writes `ok`. Nothing in automatic rotation retries it.

## Expected

After the active row reaches the failure limit and the cooldown has elapsed, rotation selects the next config even if its stored status is `failed`. With every config failed, a listing still rotates to another config and retries there once. A retry that succeeds writes `ok`, resets `consecutiveFailures`, clears `lastError` and closes the circuit. A retry that fails records the failure and leaves the circuit open.

Downloads still refuse without asking an exit while the circuit is open. A config with no endpoint is never selected, the active config is never selected in the same operation, and one operation performs at most one switch. Manual switch and check keep their current behavior and are no longer required for recovery.

## Evidence

- `apps/server/src/features/egress/service/egressPolicy/egressPolicy.ts`, `nextConfig` rejects `row.status === EgressStatus.Failed`.
- The same file's `_recover` throws on `circuitOpen` before `nextConfig` can choose another row.
- `apps/server/src/features/egress/service/egressPolicy/egressPolicy.test.ts`, "exhausts the pool into an open circuit after every config fails", encodes the dead end.
- Production `egress_config` on 2026-12-06: `02-FR-182` was `failed` with `last_error=blocked` from 2026-11-08, while a direct `yt-dlp` listing and download through it succeeded. It was never selected automatically.
- At one point all 11 rows were `failed`; `01-FR-634` was active and blocked, and downloads returned the circuit error without trying `02-FR-182`, `04-CH-FREE-2` or `05-CH-264`.

## Acceptance criteria

- [ ] After the failure limit and cooldown, rotation selects a failed row as its next candidate.
- [ ] With every row failed, a listing advances to another row and retries once instead of throwing the circuit error before the switch.
- [ ] A successful retry marks the row `ok`, resets `consecutiveFailures`, clears `lastError`, and closes the circuit.
- [ ] A failed retry records the failure and leaves the circuit open for downloads.
- [ ] Downloads still refuse without asking an exit while every row is failed.
- [ ] A row without an endpoint is never selected; the active row is not retried in the same operation; at most one switch happens per operation.
- [ ] Policy tests cover the all-failed listing recovery and the failed-row rotation.

## Verification

```sh
pnpm --filter @playliberty/server exec vitest run src/features/egress/service/egressPolicy/egressPolicy.test.ts
pnpm run build
pnpm run lint:check
```
