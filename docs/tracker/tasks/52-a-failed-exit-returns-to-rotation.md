# 52: A failed exit returns to rotation

**Status:** done
**Labels:** `bug`, `ready-for-agent`

## Outcome

`nextConfig` now treats a failed row as a candidate. It still skips the active row and any row without an endpoint, and it walks the rows in name order from the active row. Rotation is the retry that clears a failed row.

A listing is no longer stopped by the circuit before rotation. `_recover` takes whether the operation may recover while the circuit is open. With every row failed, a listing records the failure, skips the failure-limit gate that would otherwise throw first, and rotates once. The retry runs on the new config. A success writes `ok`, resets `consecutiveFailures`, clears `lastError`, and closes the circuit. A retry that fails records the failure and leaves the circuit open for downloads. A download with the circuit open still throws `EgressCircuitOpenError` before asking an exit. Manual switch and check are unchanged.

Two policy tests hold it: an all-failed pool recovers from the next listing without a manual switch, and a failed row returns to rotation at the failure limit.

See [the YouTube egress ADR](../../adr/0002-the-youtube-egress-runs-in-a-host-network-namespace.md).
