# Fetch roles from Pangolin

Status: resolved
Labels: `enhancement`, `ready-for-agent`

## Problem Statement

The admin role comes from `ADMIN_PANGOLIN_USER_IDS`, a comma-separated list of `Remote-User` values in an environment variable. Every other account is `user`. The list is a second source of truth next to Pangolin, it needs a secret edit and a restart to change, and it cannot express the demo account the product needs.

The demo account is new. It can play, pin, copy a track link and sync. It cannot create, rename or delete a playlist, set a cover, manage shares, or add, remove or retry a track. The role is a ceiling over the playlist access. Nothing in the app can express that today.

The identity pipeline already reads `Remote-User-Id`, and the mobile token flow already calls the Pangolin Integration API. The network path and the API key exist.

## Solution

The server reads the account's role from the Pangolin Integration API on `GET /me` and on every request that makes a role decision. The role is the single known entry in the user's org roles: `Admin` with `isAdmin: true` is admin, `Member` is member, and `Demo` is demo. An account with no known role is a demo, the least privileged role. The environment list, its secret and the build flags are removed.

The demo role is a ceiling. The shared action list and the server routes apply the same matrix, so a stale client cannot act and a demo never gains a write action from a share.

A development-only local reader keeps the app runnable without a Pangolin account. A test harness injects its own reader.

## Implementation Decisions

### The role source

- The read is `GET {PANGOLIN_API_URL}/org/{PANGOLIN_ORG_ID}/user/{Remote-User-Id}` with the bearer API key. The response carries `data.roles[]` with `roleId`, `name` and `isAdmin`, plus `data.isAdmin`.
- The deployment must run Pangolin 1.26.0 or later. In 1.25.x that route refuses every API key with "You do not have access to this organization", because the handler checks `req.userOrg`, which only a browser session sets. The operator upgrades Pangolin before this spec is deployed. The version prerequisite is recorded in the deployment documentation and the build command's output.
- The API key is an organization key with the `getOrgUser` action. The existing `PANGOLIN_INTEGRATION_API_KEY` is reused and renamed `PANGOLIN_API_KEY`. The key needs `getOrgUser` only for this read. The mobile token actions stay as they are.
- The read happens on `GET /me` and on every role-gated request: playlist create, rename, delete, cover, share and sync, track add, remove, retry and fetch whole, and the egress routes. Reads, streams and the account list do not make a role decision and do not call Pangolin.
- There is no role cache, no roles table and no background refresh. _Decided here:_ the role is read from Pangolin on each decision, because the Pangolin API is the only source of truth and a cache would let a demotion wait.
- The read uses `Remote-User-Id`. If the header is absent, the guarded request answers 503 and the refusal is audited. There is no lookup by username. _Decided here:_ a username can collide across identity providers, so the user id is the only safe key.
- A failed read, a timeout, a non-2xx answer, an invalid body, or more than one known role answers 503 with `RoleSourceUnavailable`. `GET /me` fails, so the app shell shows its failure state. An already loaded client can still play. The edge remains the outer gate.
- The read timeout is 3 seconds. _Decided here:_ every guarded action waits on this call, so a slow read is a failed read.
- The body is validated with Zod. Unknown fields are ignored. `data.roles` must be an array.

### The role mapping

- Admin: a role with `name === "Admin"` and `isAdmin === true`.
- Member: a role with `name === "Member"`, when no Admin role matches.
- Demo: a role with `name === "Demo"`, when no Admin or Member role matches.
- Unknown role names are ignored. An account with no known role is a demo.
- A role named `Admin` with `isAdmin: false` is ignored. A role with `isAdmin: true` and another name is ignored. The top-level `data.isAdmin` is not used for the mapping.
- The deployed Pangolin allows one role per user. The response is an array, so the server maps the single known entry. If the array contains more than one known role, the request answers 503. _Decided here:_ multi-role precedence is out of scope. The server does not choose a winner.

### The stored role

- `accounts.role` becomes the last observed role. It is written by `GET /me` only, and it is used for the `role_assigned` audit when the value changes.
- No authorization check reads `accounts.role`. `AuthAccount` loses its `role` field. The role guard returns `{ account, role }` and the route uses that value.
- A new account starts as `Demo` until `GET /me` resolves the role. _Decided here:_ the default is the least privileged role, so a request that arrives before the read cannot write.
- A guarded request that is not `GET /me` does not write the last observed role. The column is an audit aid, not a cache.

### The contract and the migration

- `UserRole` becomes `Admin = "admin"`, `Member = "member"` and `Demo = "demo"`. The old `user` value is retired.
- `ProblemCode` gains `RoleSourceUnavailable = "role_source_unavailable"`. The role read failure answers 503 with it. The clients show the existing failure surface.
- A migration updates every `accounts.role` value of `user` to `member`.
- `Account.role` stays in the contract and carries the fresh role from `GET /me`. `AccountSummary` stays without a role.
- The web client and the mobile client compare against `member` and `demo`, and keep the existing admin checks.
- The new `member` and `demo` labels are added to the English and French catalogs. The account sheet and the role display use them.

### The demo ceiling

- The role is a ceiling over the playlist access. The role never grants an action the playlist access does not grant, and the playlist access never grants an action the role denies.
- A demo keeps play, pin, copy a track link and sync. A demo loses playlist create, rename, delete, cover and share management. A demo loses track add, remove, retry and fetch whole.
- A demo cannot create a playlist, including by pasting a source. A demo can sync a playlist it owns or has a `write` share on.
- A demo can receive a share. The share routes stay owner-only, so a demo cannot grant or revoke one. The account list stays readable, because the share picker is not offered to a demo and the list carries only the summary.
- The shared action list in `packages/library` takes the role and the playlist access. `playlistActionsFor` and `trackActionsFor` return the demo's reduced set. `canWritePlaylist` becomes role-aware, so the callers that gate sync, cover, add, remove, retry and fetch whole cannot use the old access-only rule.
- The server owns the effective rule in `shared/access/`. The feature routes apply the role ceiling after the playlist access check. A denied action answers 403 with `Forbidden` and a detail that names the role. The client shows the existing problem surface.
- The demo matrix is stated once, here. The shared action list and the server rule both implement it.

### The role guard and the route enforcement

- The existing Pangolin client seam in `shared/pangolin.ts` gains one read, `readOrgUser`, implemented by `PangolinClient` and by `LocalPangolinClient`. The account feature owns the mapping and the last-observed write.
- One role guard is the only module that calls `readOrgUser` for a request. It returns the fresh role and the account. The guarded routes use it. The identity hook no longer reads the admin list and no longer sets a role.
- `GET /me` uses the guard, updates the last observed role and writes the `role_assigned` audit when the value changes, then returns the fresh role.
- The egress routes use the guard instead of `request.account.role`.
- The guard answers 503 with `RoleSourceUnavailable` when the read fails, `Remote-User-Id` is absent, the body is invalid, or more than one known role is returned. A demo-denied action answers 403 with `Forbidden`.

### The clients

- The clients read the role from `GET /me` at startup. The server is the enforcement point. The client role is only for which controls to draw.
- The web and mobile clients use the shared role-aware action list. The controls for create, rename, delete, cover, share, add track, remove track, retry and fetch whole follow the list. The demo keeps play, pin, copy and sync.
- On a 403 from a guarded action, the client invalidates `GET /me` and shows the problem. _Decided here:_ the refusal refreshes the role, so a stale client catches up without a poll.
- The account sheet shows the role label from the fresh `GET /me` read.
- A blocked action is never offered as a working control. _Decided here:_ the prototype task owns the pattern. It decides whether a control is hidden, disabled with a reason, or absent, and it owns the copy and placement. The spec owns the rule and the matrix.

### The configuration and the deployment

- `ADMIN_PANGOLIN_USER_IDS` is removed from the configuration, the identity hook, the account service, the tests, the quadlet, the build command and the architecture decision. The `pangolin_admin_user` secret, `--admin-ids` and `--replace-admin` are removed.
- The required Pangolin group is `PANGOLIN_API_URL`, `PANGOLIN_API_KEY` and `PANGOLIN_ORG_ID`. `PANGOLIN_RESOURCE_ID` stays optional for mobile. The all-or-none rule becomes: URL, key and org id are required outside test and development, and the resource id is optional.
- The mobile provisioning routes are registered only when `PANGOLIN_RESOURCE_ID` is present. A deployment without mobile still serves roles.
- The `playliberty_pangolin` secret gains `PANGOLIN_ORG_ID` and renames its key to `PANGOLIN_API_KEY`. The build command asks for the org id and writes the key. The quadlet reads the new keys.
- A production process refuses to start without `PANGOLIN_API_URL`, `PANGOLIN_API_KEY` and `PANGOLIN_ORG_ID`. A development process without them selects the local reader. A test process injects its own.
- The deployment documentation states the Pangolin 1.26.0 minimum, the `getOrgUser` action and the new secret keys.

### The local development reader

- `LocalPangolinClient` implements `readOrgUser` and returns `DEV_USER_ROLE` (`admin`, `member` or `demo`, default `admin`) for the development identity. It is selected only when the runtime is development and no Pangolin configuration is present. _Decided here:_ the seam is the existing Pangolin client, so there is no second selection rule.
- The test harness injects a Pangolin client that maps the seeded user ids to roles. The existing fixtures seed the account role for display, but the guard's read is the authorization value.
- The Vite development proxy adds `Remote-User-Id`, from `DEV_REMOTE_USER_ID` with a default. The local reader ignores the id. The real Pangolin path in development needs it.

### The blocked-action prototype

- This spec generates one prototype task under its ticket set. The task is blocked before the web and mobile client tickets and decides how a blocked action is shown, the copy, and the placement.
- The server tickets do not wait for the prototype: the configuration, role reader, role guard, contract, migration and route enforcement can start immediately.
- The task set is cut under `docs/tracker/tasks/35-fetch-roles-from-pangolin/`.

### Verification

- Unit tests cover the mapping: Admin with the flag, Admin without the flag, Member, Demo, an unknown role, no role, and more than one known role.
- Integration tests cover `GET /me`, each guarded route, a demo refusal, a missing `Remote-User-Id`, a failed read, and the `role_assigned` audit.
- End-to-end journeys cover a demo that plays, pins, copies and syncs and cannot create, rename, delete, cover, share or curate, a member that keeps today's behavior, and an admin that keeps the egress door. Both clients run the demo journey.
- The role source failure is tested at the route boundary, not with a live Pangolin instance.

## Out of Scope

- Multi-role precedence. The deployment allows one role per user, and a multi-role response is refused.
- A role cache, a roles table, a background refresh, or a live role-change event. The role refreshes on `GET /me` and on the next guarded request.
- Playlist moderation for an admin, a break-glass environment admin, or a role-assignment screen inside PlayLiberty. Pangolin owns role assignment.
- Changing the account key from the forwarded `Remote-User` username to `Remote-User-Id`.
- Automating the Pangolin upgrade. The operator upgrades to 1.26.0 or later.
- A new problem code for a demo refusal. The refusal uses `Forbidden`. The 503 uses the new `RoleSourceUnavailable`.
