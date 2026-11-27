# 03: Send pending reports after sign-in

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`02`](02-build-and-store-a-report-on-the-phone.md).

## What to build

The uploader for the pending reports. It runs after the app has a valid Pangolin edge session, on launch and on foreground. It sends one report per request to `POST /api/v1/diagnostics/reports` with the mobile client header. It sends one request at a time and never starts while another upload runs. A 2xx response deletes the report. A network failure or a 5xx response keeps the report and retries with backoff. A 401 or 403 keeps it until the next session. A 413 drops it. Any other 4xx drops it. A duplicate report id is a success.

The uploader is the first path from the phone to the database. The tests use a fake transport and the fake store from ticket 02. The real device proof comes with ticket 04.

## Acceptance criteria

- [ ] The uploader does not run before a valid session.
- [ ] A stored report reaches the route and is deleted after a 2xx response.
- [ ] A network failure and a 5xx response keep the report and retry.
- [ ] A 401 or 403 keeps the report until the next session.
- [ ] A 413 and any other 4xx drop the report.
- [ ] A duplicate 202 response is treated as success.
- [ ] Two upload runs cannot overlap.

## Verification

`pnpm --filter @playliberty/mobile run test` and `pnpm --filter @playliberty/server run test`. The mobile suite proves the retry and delete classes at the fake-transport seam. The server suite proves the accepted body.
