# Client crash reports

Status: resolved
Labels: `enhancement`, `ready-for-agent`

## Problem Statement

A crash report is a record of one failure on a phone. The app runs on phones that the operator does not hold. When a release build stops, renders a broken screen, or loses a promise, the phone keeps no evidence. The person reports "it crashed" with a route and a time at best. The operator cannot see the app version, the route, the player context, the short journey that led to the failure, the JavaScript stack, the native exit reason, or the server request that came before it.

The release is sideloaded, so no store collects a crash report. The server log records only the requests that arrived. The release build is minified, and the build artifacts that can turn a stack back into a source line are not kept. The operator is left to guess.

## Solution

The app keeps a bounded local record when a crash or an error occurs. The record holds the context the app has at that moment: app version and build, route, player context, the last actions, the last API request IDs, device and operating system, the ABI, a fingerprint, and the stack or the native exit reason. The next time the app has a valid Pangolin edge session, it sends the pending reports to the instance. The server stores them in SQLite with the account and the install, and deletes them after 90 days. The operator reads them with two SQL queries. The operator can symbolicate a stack with the release's Hermes map, R8 mapping and native symbols, which stay on the build host.

No third party is in the path. The app stays minified. The maps and the symbols never go to the phone or to the server.

## Implementation Decisions

### Sink and scope

- The sink is the instance's server and SQLite. No third-party crash service is added. The report travels to the instance, and nowhere else; the release spec's no-third-party rule holds. _Decided here:_ first-party, because the instance is private and the volume is small.
- The first client is the Android release APK. The web client and iOS are out of scope. The development client is out of scope, because it has Metro and logcat and its reports would add noise. _Decided here:_ Android release only, with the web client deferred.

### Report taxonomy

- A report has a `kind`: `crash` or `error`.
  - `crash`: a fatal JavaScript error, or a process exit that the native reader classifies as `REASON_CRASH`, `REASON_CRASH_NATIVE`, `REASON_ANR`, `REASON_LOW_MEMORY` or `REASON_SIGNALED`.
  - `error`: an unhandled promise rejection.
- A normal exit or a user-requested stop is not a crash and is not captured.
- Health events such as startup, auth, playback and sync failures are not emitted in v1. The schema carries `kind` so a later spec can add a `health` value without a migration.
- _Decided here:_ crashes and unhandled rejections only, with the health class reserved.

### Capture

- A global JavaScript error handler records a report for an uncaught error.
- An unhandled promise rejection tracker records an `error` report.
- A custom Android native module reads `ApplicationExitInfo` at startup on Android 11 and later. It stores the last exit reason, timestamp, description and, when present, the ANR trace. The next report carries that exit as its context, or as its own `crash` report when the process ended. The module also answers the ABI.
- Android 7 to 10 has no `ApplicationExitInfo`. A native crash on those versions produces no report. A Java default uncaught handler is not part of v1. _Decided here:_ the boundary is Android 11 and later, because the only complete source for a process exit is `ApplicationExitInfo`, and a Java handler would miss native crashes and OOM.
- The capture writes the report to the document directory before the process can lose it. The write is best effort for a fatal JavaScript error and impossible for a native crash that kills the process. The native reader closes that gap on the next start.
- The native reader has no Jest seam; the emulator is its check. The test matrix has no image below API 30, so the Android 7 to 10 boundary is documented, not tested.

### Report shape and privacy

- A report carries: report id, install id, kind, app version, versionCode, platform, OS version, device model, device brand, ABI, route template, fingerprint, stack or native exit detail, breadcrumbs, request ids, player context and capture time.
- The player context carries the current track id, position in seconds, duration in seconds, playing state and queue length. It does not carry the track title, the playlist name or the playlist id.
- The route is the router template, for example the playlist detail or the track detail, not a full URL with parameters.
- Breadcrumbs are a bounded ring of the last 50 events. An event is a route change, an API failure with status and request id, a playback start or failure, or an app state change. Each event carries a timestamp and a short label.
- Request ids are the last 5 request ids and statuses. They are empty until the server returns an `X-Request-Id` response header.
- The install id is a random UUID created on first launch and stored on the device. The account id is added by the server from the edge identity. The app does not send an account id.
- The report never carries an access token, a refresh token, an authorization header, a credentialed media URL, a playlist name, a track title or a file path from the user's device.
- The redaction removes the access-token query parameters and any URL with a credential from the stack, the breadcrumbs and the context.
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
- The storage table is `client_report`. It holds the report id as the primary key, the install id, the account id, the kind, the app version, the versionCode, the platform, the OS version, the device model, the device brand, the ABI, the route, the fingerprint, the stack, the native exit detail, the breadcrumbs as JSON, the request ids as JSON, the player context as JSON, the capture time and the received time.
- The account id is a foreign key to the account, with `onDelete: cascade`. An account deletion removes its reports.
- The table has an index on `(fingerprint, received_at)` for the grouped query and an index on `received_at` for the prune.
- The route writes the row with the insert-or-ignore form on the report id.
- The route logs no dedicated alert. The normal request log records the request and the response.
- _Decided here:_ the route path, the one-report body, the idempotent 202, the table shape, the cascade and the ignored unknown fields.

### Correlation

- The server adds `X-Request-Id` to every response, using the request id it already generates or accepts. The error response keeps the body shape and gains the header.
- The mobile transport exposes the response header to the failure path. The API error carries the request id when the header is present. The breadcrumb for an API failure stores the request id and the status.
- A report and a server log line can be joined by the request id.
- _Decided here:_ the response header and the client capture. The server already has the request id, but it does not return it today.

### Symbolication and release artifacts

- The release keeps the diagnostics evidence spec [`32`](32-release-the-android-app.md) defines beside the APK.
- The release process copies that evidence beside the APK in the same run that runs the prebuild and the Gradle release build. The generated Android project is temporary.
- The release process fails when a required artifact is missing. The release runbook's checklist row is the check.
- The artifacts stay on the build host. They are not uploaded to the server and not packaged in the APK. The APK stays minified and stripped.
- The operator can symbolicate a JavaScript stack with the Hermes map and `metro-symbolicate`, an R8 stack with `retrace` and the mapping, and a native stack with `ndk-stack` and the unstripped libraries. The diagnostics runbook names the three commands.
- The fingerprint is computed on the device from the kind, the error name and message, the route and the raw stack. It is stable within one build and not across builds. The SQL groups by app version and fingerprint. Cross-build grouping needs the map at ingest and is out of scope.
- _Decided here:_ the copy-at-build rule, the failure on a missing artifact, the build-host location, the per-build fingerprint and the manual symbolication.

### Read path, retention and alerting

- The read path is SQL. The diagnostics runbook carries the grouped query and the detail query.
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

## Out of Scope

- Web client crash reports and iOS crash reports.
- Native crash capture on Android 7 to 10, and a Java default uncaught handler.
- A third-party crash service, a SaaS, Sentry, Crashlytics or Play Console.
- Alerting, a webhook, email, a status page and an admin page.
- Cross-build fingerprint grouping and symbolication at ingest.
- Health events such as startup, auth, playback and sync failures. The schema reserves the class.
- A user-facing crash dialog, a render-error fallback screen or retry UI, an opt-in prompt and a consent screen.
- Rate limiting per install or per account. The pending report bound and the body limit are the only bounds.
- Performance metrics, traces, session tracking and crash-free rate.
- Remote log collection from an older build. The manual `adb bugreport` path stays a runbook step.
- Changes to the player, the library or the sync. The report reads their state only.
