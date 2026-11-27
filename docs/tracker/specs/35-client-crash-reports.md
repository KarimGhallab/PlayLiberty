# Client crash reports

Status: ready
Labels: `enhancement`, `ready-for-agent`

## Problem Statement

A crash report is a record of one failure on a phone. The app runs on phones that the operator does not hold. When a release build stops, renders a broken screen, or loses a promise, the phone keeps no evidence. The person reports "it crashed" with a route and a time at best. The operator cannot see the app version, the route, the player context, the short journey that led to the failure, the JavaScript stack, the native exit reason, or the server request that came before it.

The release is sideloaded, so no store collects a crash report. The server log records only the requests that arrived. The release build is minified, and the build artifacts that can turn a stack back into a source line are not kept. The operator is left to guess.

## Solution

The app keeps a bounded local record when a crash or an error occurs. The record holds the context the app has at that moment: app version and build, route, player context, the last actions, the last API request IDs, device and operating system, the ABI, a fingerprint, and the stack or the native exit reason. The next time the app has a valid Pangolin edge session, it sends the pending reports to the instance. The server stores them in SQLite with the account and the install, and deletes them after 90 days. The operator reads them with two SQL queries. The operator can symbolicate a stack with the release's Hermes map, R8 mapping and native symbols, which stay on the build host.

No third party is in the path. The app stays minified. The maps and the symbols never go to the phone or to the server.

## User Stories

1. As the operator, I want a report after a release build fails, so that I can see the app version, the route and the time of the failure.
2. As the operator, I want the JavaScript stack and the matching Hermes map, so that I can find the source file and line.
3. As the operator, I want the native exit reason, so that I can tell a crash from an ANR (application not responding), a low-memory kill or a user stop.
4. As the operator, I want the R8 mapping, so that an obfuscated Java or Kotlin frame becomes a class and a method.
5. As the operator, I want the unstripped native libraries, so that a native address becomes a function.
6. As the operator, I want the app version, versionCode and build SHA, so that I pick the exact release artifacts.
7. As the operator, I want the ABI (the CPU architecture of the native library), so that I pick the right native symbols.
8. As the operator, I want the last API request IDs and status codes, so that I find the server log line for the request.
9. As the operator, I want the last actions as breadcrumbs, so that I can reconstruct the path to the failure.
10. As the operator, I want the player context, so that I can see whether the failure happened during playback.
11. As the operator, I want the install ID, so that I can see repeated failures from one install.
12. As the operator, I want the account ID, so that I can ask the right person without guessing.
13. As the operator, I want a fingerprint, so that I can group reports that share one failure.
14. As the operator, I want two SQL queries, so that I can triage without a new web surface.
15. As the operator, I want the records deleted after 90 days, so that the database stays small.
16. As the operator, I want no alert, so that I decide when to look.
17. As the operator, I want no third-party request, so that the private instance stays private.
18. As the operator, I want a duplicate upload to be a no-op, so that a retry cannot create a second row.
19. As the operator, I want an account deletion to remove its reports, so that the data follows the account.
20. As the operator, I want the Android 7 to 10 native boundary documented, so that I do not expect a native report from an old phone.
21. As the operator, I want the captured time, so that I can align the report with the server log.
22. As the operator, I want a report for an unhandled promise rejection, so that I can see failures that do not stop the app.
23. As the operator, I want the ANR trace from a native exit, so that I can see the blocked main thread.
24. As the operator, I want the device brand and model, so that I can spot a device family.
25. As the operator, I want the upload to retry on a network failure and a 5xx response, so that a flaky mobile network does not lose the report.
26. As the operator, I want a 4xx response other than an auth refusal to drop the report, so that a bad report does not loop forever.
27. As the app user, I want the app to show a recoverable state after a render error, so that I can retry instead of losing the session.
28. As the app user, I want the report to leave out tokens, credentialed URLs, playlist names and track titles, so that my data stays private.
29. As the app user, I want the upload to wait for a valid session, so that a crash at startup does not create a failed request loop.
30. As the app user, I want the pending reports to stop at 100 reports or 10 MB, so that a crash loop cannot fill my phone.
31. As the app user, I want the app to stay minified, so that the size and the performance do not change for diagnostics.
32. As the developer, I want one report schema shared by the app and the server, so that the two sides cannot drift.
33. As the developer, I want the release build to fail when a map, the R8 mapping or a symbol set is missing, so that no release ships without the evidence.
34. As the developer, I want the release runbook to name the symbolication commands, so that the operator can run them under pressure.
35. As the developer, I want the native reader to run at startup, so that the last exit is ready before the next failure.
36. As the developer, I want the reporter to run only in the Android release build, so that the dev client keeps its Metro logs and the scope stays small.
37. As the maintainer, I want the first reporter release to be the boundary, so that the spec does not promise recovery for older crashes.
38. As the maintainer, I want the no-third-party rule from the release spec to stay in force, so that diagnostics do not open a new path out of the instance.

## Implementation Decisions

### Sink and scope

- The sink is the instance's server and SQLite. No third-party crash service is added. The release spec's no-third-party rule still holds. The report travels to the instance, and nowhere else. _Decided here:_ first-party, because the instance is private and the volume is small.
- The first client is the Android release APK. The web client and iOS are out of scope. The development client is out of scope, because it has Metro and logcat and its reports would add noise. _Decided here:_ Android release only, with the web client deferred.

### Report taxonomy

- A report has a `kind`: `crash` or `error`.
  - `crash`: a fatal JavaScript error, a render error caught by the root boundary, or a process exit that the native reader classifies as `REASON_CRASH`, `REASON_CRASH_NATIVE`, `REASON_ANR`, `REASON_LOW_MEMORY` or `REASON_SIGNALED`.
  - `error`: an unhandled promise rejection.
- Health events such as startup, auth, playback and sync failures are not emitted in v1. The schema carries `kind` so a later spec can add a `health` value without a migration.
- _Decided here:_ crashes and unhandled rejections only, with the health class reserved.

### Capture

- A root error boundary wraps the app. A render error shows a plain fallback with a retry action, and the boundary records a report before it renders the fallback.
- A global JavaScript error handler records a report for an uncaught error that the boundary does not see.
- An unhandled promise rejection tracker records an `error` report.
- A custom Android native module reads `ApplicationExitInfo` at startup on Android 11 and later. It stores the last exit reason, timestamp, description and, when present, the ANR trace. The next report carries that exit as its context, or as its own `crash` report when the process ended. The module also answers the ABI.
- Android 7 to 10 has no `ApplicationExitInfo`. A native crash on those versions produces no report. A Java default uncaught handler is not part of v1. _Decided here:_ the boundary is Android 11 and later, because the only complete source for a process exit is `ApplicationExitInfo`, and a Java handler would miss native crashes and OOM.
- The capture writes the report to the document directory before the process can lose it. The write is best effort for a fatal JavaScript error and impossible for a native crash that kills the process. The native reader closes that gap on the next start.

### Report shape and privacy

- A report carries: report id, install id, kind, app version, versionCode, build SHA, platform, OS version, device model, device brand, ABI, route template, fingerprint, stack or native exit detail, breadcrumbs, request ids, player context and capture time.
- The player context carries the current track id, position in seconds, duration in seconds, playing state and queue length. It does not carry the track title, the playlist name or the playlist id.
- The route is the router template, for example the playlist detail or the track detail, not a full URL with parameters.
- Breadcrumbs are a bounded ring of the last 50 events. An event is a route change, an API failure with status and request id, a playback start or failure, or an app state change. Each event carries a timestamp and a short label.
- Request ids are the last 5 request ids and statuses. They are empty until the server returns an `X-Request-Id` response header.
- The install id is a random UUID created on first launch and stored on the device. The account id is added by the server from the edge identity. The app does not send an account id.
- The report never carries an access token, a refresh token, an authorization header, a credentialed media URL, a playlist name, a track title or a file path from the user's device.
- The redaction removes the access-token query parameters and any URL with a credential from the stack, the breadcrumbs and the context. A test with a fake token proves the redaction.
- _Decided here:_ the exact field set and the redaction list.

### Pending reports and upload

- The app stores reports as one file per report in the document directory. The pending report count is bounded at 100 reports or 10 MB, whichever comes first. When the bound is reached, the oldest report is deleted.
- The app truncates a report to 256 KB. The stack and the breadcrumbs are the fields that shrink first. A report that is still too large is dropped.
- The upload starts after the app has a valid edge session. It runs on launch and when the app returns to the foreground. It does not run before the first authenticated request.
- The upload sends one report per request to `POST /api/v1/diagnostics/reports`. The report id is the idempotency key.
- The client deletes a report only after a 2xx response. A network failure or a 5xx response keeps the report and retries with backoff. A 4xx response other than 401, 403 and 413 drops the report, because the server will refuse it again. A 401 or 403 keeps it until the next session. A 413 drops it after the truncation rule has already failed.
- The upload runs one request at a time. It does not run while another upload runs.
- _Decided here:_ the pending report bound, the 256 KB report cap, the retry classes and the one-at-a-time drain.

### Server endpoint and storage

- The route is `POST /api/v1/diagnostics/reports`, behind the existing identity and CSRF hooks. The request carries the mobile client header. The edge identity supplies the account. The route does not read the access token.
- The request body is one report. The response is `202 Accepted` with the report id. A duplicate report id is also `202` and writes nothing. The route is idempotent.
- The body limit is 1 MB. The route validates the report with the shared contract schema. A malformed body is `400` with the existing invalid-request problem. An unknown field is ignored, not refused, so a newer client can add a field without a server change.
- The storage table is `client_report`. It holds the report id as the primary key, the install id, the account id, the kind, the app version, the versionCode, the build SHA, the platform, the OS version, the device model, the device brand, the ABI, the route, the fingerprint, the stack, the native exit detail, the breadcrumbs as JSON, the request ids as JSON, the player context as JSON, the capture time and the received time.
- The account id is a foreign key to the account, with `onDelete: cascade`. An account deletion removes its reports.
- The table has an index on `(fingerprint, received_at)` for the grouped query and an index on `received_at` for the prune.
- The route writes the row with the insert-or-ignore form on the report id.
- The route logs no dedicated alert. The normal request log records the request and the response.
- _Decided here:_ the route path, the one-report body, the idempotent 202, the table shape, the cascade and the ignored unknown fields.

### Correlation

- The server adds `X-Request-Id` to every response, using the request id it already generates or accepts. The error response keeps the body shape and gains the header.
- The mobile transport exposes the response header to the failure path. The API error carries the request id when the header is present. The breadcrumb for an API failure stores the request id and the status.
- The report carries the last 5 request ids. A report and a server log line can be joined by that value.
- _Decided here:_ the response header and the client capture. The server already has the request id, but it does not return it today.

### Symbolication and release artifacts

- The release process keeps the Hermes source map, the R8 mapping, the unstripped native libraries for each ABI, the built JavaScript bundle and a build record with the version, versionCode, build SHA, build time, Hermes flag and minify flag.
- The release process copies these files next to the APK in the release directory, in the same run that runs the prebuild and the Gradle release build. The generated Android project is temporary.
- The release process fails when a required artifact is missing. The release checklist gains one row: the artifacts are present.
- The artifacts stay on the build host. They are not uploaded to the server and not packaged in the APK. The APK stays minified and stripped.
- The operator can symbolicate a JavaScript stack with the Hermes map and `metro-symbolicate`, an R8 stack with `retrace` and the mapping, and a native stack with `ndk-stack` and the unstripped libraries. The release runbook names the three commands.
- The fingerprint is computed on the device from the kind, the error name and message, the route and the raw stack. It is stable within one build and not across builds. The SQL groups by app version and fingerprint. Cross-build grouping needs the map at ingest and is out of scope.
- _Decided here:_ the artifact set, the copy-at-build rule, the failure on a missing artifact, the build-host location, the per-build fingerprint and the manual symbolication.

### Read path, retention and alerting

- The read path is SQL. The spec and the diagnostics runbook carry two queries:
  - The grouped query groups by app version, kind and fingerprint and returns the count, the first seen, the last seen, the newest report id and the route.
  - The detail query selects one report by id and prints the fields that hold the stack, the breadcrumbs, the request ids and the player context.
- The prune service deletes reports older than 90 days. The existing prune cron owns the schedule.
- There is no alert, no webhook, no email and no admin page in v1. The operator queries the database when they choose.
- _Decided here:_ SQL-only read, the 90-day retention and no alert.

### Contracts

- The shared contracts package carries the client report schema, the report kind, the request and response shapes, and the field limits. The server validates with the schema. The app builds the same shape.
- The contract schema is the single owner of the wire field names.
- _Decided here:_ one shared schema.

### Release and rollout

- The reporter ships in the next Android release. That release is the first release that keeps the map, the R8 mapping and the native symbols.
- The first reporter release captures failures from that build onward. A failure on an older build is not recoverable from the app. A device the operator can reach can still produce `adb bugreport`, `dumpsys activity exit-info` and `adb logcat -b crash`.
- The reporter runs in the release build only. The development build keeps Metro and logcat.
- _Decided here:_ the rollout boundary and the manual path for an older build.

## Testing Decisions

A good test asserts external behavior. It does not assert a private function, a file layout, a style value or a log sentence. The test must fail when the behavior a user or an operator relies on changes. The tests use the existing seams before new ones.

The seams are:

1. The server HTTP route, through the existing test context and request injection.
2. The shared report schema, where the route cannot reach an edge case.
3. The mobile report builder, as a pure function.
4. The mobile pending report store and uploader, with a fake file store and a fake transport.
5. The root error boundary and the global handler, as a component test.
6. The release artifact copy, as a pure function if the release script is split for it.
7. The native exit reader, on the emulator in the release acceptance test.

The ideal is one seam. The server and the client cannot share one, so the split above is the minimum. The native reader has no Jest seam because the platform API is the subject.

### Server route

One route test proves:

- A valid report with the edge identity and the client header writes one row and answers 202.
- A second POST with the same report id answers 202 and writes no second row.
- A missing client header is refused by the existing CSRF hook.
- A malformed body answers 400 and writes nothing.
- A body above the 1 MB limit is refused.
- An account deletion removes the account's reports.
- The grouped query returns the count and the first and last seen for seeded reports.
- The prune deletes a report older than 90 days and keeps a newer one.

Prior art: the egress and session route tests, and the prune service test over the test context.

### Shared report schema

If the contract schema has edge cases that the route test does not reach, a unit test in the contracts package covers them: an unknown field is ignored, a required field is required, and a field above its limit is refused. The route test remains the owner of the contract behavior. The schema test is the smaller seam, used only where the route cannot show the case.

### Mobile report builder

The report builder is pure. The input is an error, the route, the player context, the breadcrumbs and the device facts. The output is the report object. A unit test covers the field set, the redaction of a fake token and a credentialed URL, the truncation to 256 KB, the 50-breadcrumb bound and the fingerprint stability for the same input.

### Mobile pending report store and uploader

The store and uploader use a fake file store and a fake transport. The tests cover:

- The pending report count stops at 100 reports or 10 MB and drops the oldest.
- A report is deleted after a 2xx response.
- A network failure and a 5xx response keep the report and retry.
- A 401 or 403 keeps the report until the next session.
- The uploader does not run before a valid session.
- A duplicate response is treated as success.

Prior art: the mobile query client tests with a fake query function, and the file system mock used by the cover sheet tests.

### Root error boundary

A component test renders a child that throws. It asserts that the fallback appears and that one report is recorded. A test of the global handler asserts that an uncaught error outside the boundary records one report. The native reader has no Jest seam. The release acceptance test on the emulator covers it.

### Release artifact copy

The release script's artifact copy is a pure function if the script is split for it. A Node test covers the required artifact set and the failure when one is missing. If the script stays monolithic, the release checklist is the only test, and the spec records that. The pure function is preferred.

### Native exit reader

The `ApplicationExitInfo` reader is verified on the emulator in the release acceptance test: force a native crash on Android 11 or later, start the app, and make sure the next report carries the exit reason. The Android 7 to 10 boundary is checked by reading the documented boundary, not by a test, because the test matrix has no image below the boundary. The report records the boundary.

## Out of Scope

- Web client crash reports and iOS crash reports.
- Native crash capture on Android 7 to 10, and a Java default uncaught handler.
- A third-party crash service, a SaaS, Sentry, Crashlytics or Play Console.
- Alerting, a webhook, email, a status page and an admin page.
- Cross-build fingerprint grouping and symbolication at ingest.
- Health events such as startup, auth, playback and sync failures. The schema reserves the class.
- A user-facing crash dialog, an opt-in prompt and a consent screen.
- Rate limiting per install or per account. The pending report bound and the body limit are the only bounds.
- Performance metrics, traces, session tracking and crash-free rate.
- Remote log collection from an older build. The manual `adb bugreport` path stays a runbook step.
- Changes to the player, the library or the sync. The report reads their state only.

## Further Notes

- The release spec's no-third-party rule still holds. This spec adds a first-party path to the instance.
- The first reporter release cannot recover a failure from an older build. A reachable device can still produce `adb bugreport`, `dumpsys activity exit-info` and `adb logcat -b crash`. The diagnostics runbook owns those commands.
- The maps and symbols stay on the build host. The server stores the raw stack. The operator moves a report's stack to the build host for symbolication.
- The fingerprint is per build. A new build starts a new group. This is the cost of keeping the map off the server.
- The app stays minified and the APK stays stripped. The artifacts are build outputs, not app content.
