# Client crash reports

This runbook reads the reports the Android release app stores on the instance and turns a stack back into source.
The decisions are owned by [`36-client-crash-reports`](../tracker/specs/36-client-crash-reports.md). The release
directory and the Android boundary are in the [Android release runbook](android-release.md).

The app keeps one report per failure and uploads it after a valid Pangolin session; the server stores it in
`client_report`. Retention, the upload rules and the no-alert rule are the spec's; this runbook reads the rows.

## Where the reports are

On the production host, the server's SQLite database is:

```text
/srv/playliberty/data/playliberty.db
```

Inside the pod it is `/data/playliberty.db`. Open it read-only when you only read:

```sh
sqlite3 -readonly /srv/playliberty/data/playliberty.db
```

Print the columns once if you need them:

```sql
.headers on
.mode column
PRAGMA table_info(client_report);
```

## The grouped query

One row per app version, kind and fingerprint. A new build starts a new group ([spec 36](../tracker/specs/36-client-crash-reports.md#symbolication-and-release-artifacts)). The newest report id and its route come from the same group.

```sql
.headers on
.mode column
WITH grouped AS (
  SELECT
    app_version,
    kind,
    fingerprint,
    COUNT(*) AS reports,
    MIN(received_at) AS first_seen,
    MAX(received_at) AS last_seen
  FROM client_report
  GROUP BY app_version, kind, fingerprint
),
ranked AS (
  SELECT
    app_version,
    kind,
    fingerprint,
    id,
    route,
    ROW_NUMBER() OVER (
      PARTITION BY app_version, kind, fingerprint
      ORDER BY received_at DESC, id DESC
    ) AS rank
  FROM client_report
)
SELECT
  grouped.app_version,
  grouped.kind,
  grouped.fingerprint,
  grouped.reports,
  grouped.first_seen,
  grouped.last_seen,
  ranked.id AS newest_id,
  ranked.route
FROM grouped
JOIN ranked
  ON ranked.app_version = grouped.app_version
 AND ranked.kind = grouped.kind
 AND ranked.fingerprint = grouped.fingerprint
 AND ranked.rank = 1
ORDER BY grouped.last_seen DESC;
```

## The detail query

Set the report id from the grouped answer. This prints the stack, the native exit, the breadcrumbs, the request ids
and the player context.

```sql
.headers on
.mode line
.parameter set :id '00000000-0000-4000-8000-000000000000'
SELECT
  id,
  install_id,
  account_id,
  kind,
  received_at,
  captured_at,
  app_version,
  version_code,
  platform,
  os_version,
  device_model,
  device_brand,
  abi,
  route,
  fingerprint,
  stack,
  native_exit,
  breadcrumbs,
  request_ids,
  player
FROM client_report
WHERE id = :id;
```

A failed request's `request_ids` entry is the same `X-Request-Id` the server logged for that request. Use it to find
the request line in the server log; the report's ids are its recent failures, newest last.

## Release artifacts

The release script writes one directory:

```text
apps/mobile/dist/playliberty-<version>/
  playliberty-<version>.apk
  index.android.bundle
  index.android.bundle.map
  mapping.txt
  native/<abi>/*.so
  build.json
```

`build.json` carries the version, versionCode, build time and the Hermes and minify flags. The APK has no
map and no symbol file. Never upload the maps or the unstripped libraries to the server.

Take the stack from the detail query, write it to a local file, and run the matching command on the build host.

## JavaScript stack

`metro-symbolicate` reads the Hermes map and the stack. Use the app's wrapper so the Metro copy Expo already depends
on is the one used:

```sh
node apps/mobile/scripts/symbolicate-js.mjs \
  apps/mobile/dist/playliberty-<version>/index.android.bundle.map \
  < stack.txt
```

The stack line must name the bundle and a generated line and column, for example:

```text
TypeError: cannot read queue
    at play (index.android.bundle:1:123456)
```

The answer is the original source path and line. A frame with no source mapping is reported as unmapped rather than
guessed.

## Java or Kotlin stack

`retrace` reads the R8 mapping and an obfuscated stack:

```sh
"$ANDROID_HOME/cmdline-tools/latest/bin/retrace" \
  apps/mobile/dist/playliberty-<version>/mapping.txt stack.txt
```

The stack names an obfuscated class and method, for example:

```text
java.lang.NullPointerException: Attempt to invoke virtual method
    at a.b.c(SourceFile:1)
```

The answer is the original class, method and line.

## Native stack

`ndk-stack` reads the unstripped libraries for one ABI. The report's `abi` field picks the directory. The NDK path is
the one installed with the Android SDK:

```sh
"$(ls -d "$ANDROID_HOME"/ndk/*/ndk-stack | sort -V | tail -1)" \
  -sym apps/mobile/dist/playliberty-<version>/native/arm64-v8a \
  -dump stack.txt
```

The stack names the library and the offset, for example:

```text
Fatal signal 11 (SIGSEGV)
    #00 pc 0000000000012345 /data/app/.../lib/arm64-v8a/libplay.so
```

The answer is the function and, when the library was built with the symbols, the source file and line.

## Android 7 to 10

Android 7 to 10 has no native report ([the boundary](../tracker/specs/36-client-crash-reports.md#capture)). Use the
platform tools on a reachable device instead:

```sh
adb bugreport > bugreport.zip
adb shell dumpsys activity exit-info dev.playliberty.app
adb logcat -b crash
```
