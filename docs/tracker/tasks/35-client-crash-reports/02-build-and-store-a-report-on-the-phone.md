# 02: Build and store a report on the phone

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`01`](01-accept-a-client-report.md).

## What to build

The report builder and the pending report store. A failure, its route, the player context, the breadcrumbs and the device facts become one report object that matches the shared contract. The builder redacts credentialed URLs and tokens, truncates the stack and the breadcrumbs to 256 KB, keeps at most 50 breadcrumbs, and computes the fingerprint from the kind, the error name and message, the route and the raw stack. The install id is a random UUID created once and stored on the device. The report carries the app version, versionCode, build SHA, platform, OS version, device model, device brand and the ABI. The build SHA can be empty until ticket 07. The ABI is null until ticket 06.

The pending reports are one file per report in the document directory. The store stops at 100 reports or 10 MB, whichever comes first, and deletes the oldest report when the bound is reached. The store reads and deletes a report by id. No upload is part of this ticket.

The builder is a pure function. The store has a file adapter that the tests replace with a fake.

## Acceptance criteria

- [ ] A test error produces a report with the full field set.
- [ ] A fake token and a credentialed URL are absent from the stack, the breadcrumbs and the context.
- [ ] A large stack and many breadcrumbs are truncated to 256 KB, and the breadcrumbs stop at 50.
- [ ] The same input produces the same fingerprint; a different error, route or stack changes it.
- [ ] The install id is stable across calls and is stored.
- [ ] The store stops at 100 reports or 10 MB and drops the oldest.
- [ ] A stored report is read back and deleted by id.
- [ ] The device model and brand are present; the ABI is null until ticket 06.

## Verification

`pnpm --filter @playliberty/mobile run test`. The builder and store suites prove the list above.
