# 124: A failed exit is never retried

**State:** `triaged`
**Category:** `bug`
**Labels:** `bug`, `ready-for-agent`
**Blocked by:** None. Can start immediately.
**Tickets:** [`52`](../tasks/52-a-failed-exit-returns-to-rotation.md)

## Agent Brief

**Category:** bug
**Summary:** A config whose row is `failed` is excluded from rotation for good. A transient YouTube refusal or a repaired network path keeps the exit out of service until an operator switches to it and checks it by hand.

**Current behavior:**
The policy increments `consecutiveFailures` on the active row. After the failure limit and the cooldown, it asks `nextConfig` for the next row, and `nextConfig` accepts only rows whose status is not `failed` and whose endpoint is present. Once every row is failed, the circuit is open. A download throws `EgressCircuitOpenError` without asking an exit. A listing may run while the circuit is open, but the recovery path throws after recording the failure when the circuit is open, before it can select another row. The only automatic write of `ok` is a successful listing on the already-active row; the only way to make a failed row active is the manual switch action.

**Desired behavior:**
After the failure limit and the cooldown, rotation treats a failed row as a candidate again and retries it. When every row is failed, a listing still advances to another row and retries once. A success writes `ok`, resets `consecutiveFailures`, clears `lastError` and closes the circuit. A retry that fails records the failure and leaves the circuit open. Downloads remain refused while the circuit is open. A row without an endpoint is never selected, the active row is never selected in the same operation, and one operation performs at most one switch. Manual switch and check keep their current behavior.

**Key interfaces:**

- `EgressPolicyClient` rotation and recovery.
- `egress_config` rows: `status`, `consecutiveFailures`, `lastSwitchAt`.
- The circuit derived from those rows.
- No new setting, column or operator surface.

**Acceptance criteria:**

- [ ] A failed row is selected by rotation after the failure limit and cooldown.
- [ ] With every row failed, a listing rotates to another row and retries there instead of throwing the circuit error first.
- [ ] A successful retry marks the row `ok`, resets `consecutiveFailures`, clears `lastError`, and closes the circuit.
- [ ] A failed retry records the failure and leaves the circuit open for downloads.
- [ ] Downloads still refuse without asking an exit while the circuit is open.
- [ ] Endpointless rows stay ineligible; the active row is not retried in the same operation; at most one switch happens per operation.
- [ ] Policy tests cover the all-failed listing recovery and the failed-row rotation.

**Out of scope:**

- Changing the failure-limit or cooldown defaults.
- New operator settings or UI.
- Persisting a retry timestamp.

## Observed

- `nextConfig` accepts only rows whose status is not `failed` and whose endpoint is present.
- With every row failed, the recovery path throws `EgressCircuitOpenError` after recording the failure, before `nextConfig` can choose another row.
- A failed row becomes `ok` only when a listing succeeds on that row while it is already active. The manual switch action is the only way to make it active.
- On 2026-12-06 the production row for `02-FR-182` was still `failed` with `last_error=blocked` from 2026-11-08, while a direct listing and a download through that config both succeeded. Rotation never selected it.

## Expected

- A failed row returns to rotation after the failure limit and cooldown.
- An all-failed pool recovers through a listing without an operator switch.
- A successful retry clears the row's failure state and closes the circuit.
- Downloads stay gated by the circuit until a listing proves an exit works.

## Evidence

- `apps/server/src/features/egress/service/egressPolicy/egressPolicy.ts`, `nextConfig` filters `row.status !== EgressStatus.Failed`.
- The same file's `_recover` throws on `circuitOpen` before it reaches `nextConfig`.
- `apps/server/src/features/egress/service/egressPolicy/egressPolicy.test.ts`, "exhausts the pool into an open circuit after every config fails", asserts the current dead end.
- Production `egress_config`: `02-FR-182` had `status=failed`, `last_error=blocked`, `last_attempt_at=2026-11-08T15:22:39.312Z`. On 2026-12-06, `yt-dlp` through `02-FR-182` returned the video's JSON and downloaded a 309156-byte m4a.
- Production also reached a state where all 11 rows were `failed`; `01-FR-634` was active and blocked, and every download threw `EgressCircuitOpenError` without trying `02-FR-182`, `04-CH-FREE-2` or `05-CH-264`.
