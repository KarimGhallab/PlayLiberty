# 01: Expand the role values and migrate the stored role

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

`UserRole` now carries `admin`, `member` and `demo`, and the old `user` value is gone from the contract, the fixtures and both clients. `0010_member_role.sql` updates every stored `user` to `member`; a second migration run is a no-op, proven by a test that applies the first nine migrations, inserts a `user`, and runs the full set twice. The mobile account sheet renders the member and demo labels beside the admin mark, and the English and French catalogs carry both. A new account starts as the least privileged role until `GET /me` observes the real one.

Verified with `pnpm run build`, `pnpm run lint:check`, the server suite (561 tests), the web suite (626 tests), the mobile suite (557 tests), the web E2E suite (47 journeys), and a manual `/me` check that returned `admin`, `member` and `demo` under the local reader. The mobile APK built, but the mobile E2E run did not start: the emulator disappeared during the Gradle build and `adb` reported no device.

See [`35-fetch-roles-from-pangolin`](../../specs/35-fetch-roles-from-pangolin.md).
