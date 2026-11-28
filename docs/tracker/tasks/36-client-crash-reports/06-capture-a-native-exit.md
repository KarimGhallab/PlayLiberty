# 06: Capture a native exit on Android 11 and later

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`03`](03-send-pending-reports-after-sign-in.md).

## Outcome

`apps/mobile/modules/application-exit` is an app-owned Expo module: a package manifest, `expo-module.config.json`, a Gradle library, `ApplicationExitModule` and the API 30 `ApplicationExitReader30`. The module answers the ABI and reads `ApplicationExitInfo` only at API 30 or later, keeps only the crash-class reasons the spec lists, returns the newest unhandled exit with its timestamp, description and ANR trace, and stores the acknowledged timestamp in `SharedPreferences`. On an older Android it returns no exit and still answers the ABI.

`ApplicationExitReader` maps the native exit to the contract, caches it for one launch, clears it after acknowledgement and supplies the ABI to `readDeviceFacts`. `capturePendingApplicationExit` records the startup exit as its own `crash` report before the session gate. The builder caps the native trace within the report's size cap.

The module is autolinked from `modules/`; no separate app config plugin is needed. `expo-modules-autolinking search` lists `application-exit`, and `:application-exit:compileDebugKotlin` succeeds. Tests cover the JS mapping, the clean exit, the ABI, the device facts and the native-exit report. The forced native-crash emulator acceptance was not run.

See [`36-client-crash-reports`](../../specs/36-client-crash-reports.md).
