# 01: Accept a client report on the server

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** None. Can start immediately.

## What to build

The shared contract schema for one client report, and the instance's first endpoint that accepts it. A signed-in Android client posts one report to `POST /api/v1/diagnostics/reports`. The route passes the existing identity and CSRF hooks, takes the account from the edge identity, validates the body against the shared schema, and stores one row in a new `client_report` table. The response is `202 Accepted` with the report id. A report id that already exists answers `202` and writes nothing. A malformed body answers `400` with the existing invalid-request problem. The body limit is 1 MB. An unknown field is ignored.

The table holds the report id as the primary key, the install id, the account id, the kind, the app version, the versionCode, the build SHA, the platform, the OS version, the device model, the device brand, the ABI, the route, the fingerprint, the stack, the native exit detail, the breadcrumbs as JSON, the request ids as JSON, the player context as JSON, the capture time and the received time. The account id is a foreign key with a cascade. The table has an index on the fingerprint and the received time, and an index on the received time. The existing prune cron deletes rows older than 90 days.

No app capture is part of this ticket. The route is proven with request injection over the test context.

## Acceptance criteria

- [ ] A valid report with the edge identity and the mobile client header writes one row and answers 202 with the report id.
- [ ] A second POST with the same report id answers 202 and writes no second row.
- [ ] A missing mobile client header is refused by the existing CSRF hook.
- [ ] A malformed body answers 400 and writes nothing.
- [ ] A body above 1 MB is refused.
- [ ] An account deletion removes the account's reports.
- [ ] Seeded reports can be grouped by app version, kind and fingerprint with a count and the first and last received time.
- [ ] The prune deletes a report older than 90 days and keeps a newer one.

## Verification

`pnpm --filter @playliberty/server run test`. The route test proves the list above. Run the grouped query against the test database to prove the columns and the index.
