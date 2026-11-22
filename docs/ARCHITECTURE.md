# Architecture

PlayLiberty is a pnpm workspaces monorepo built with TypeScript (`tsc`). Workspace packages are scoped `@playliberty/*` and consumed through `workspace:*` and the `tsconfig.depcruise.json` paths. The server, web client, mobile client, shared contracts, the shared client protocol, the shared playable rule, design tokens, shared UI decisions, localization package, shared query keys, and YouTube adapter exist. The mobile app is distributed as a signed, sideloaded Android APK. The non-obvious choices are recorded in [ADRs](adr/).

## Components

### The applications

- `apps/server` - owns accounts (from Pangolin identity), playlists, associations, the media store, sync, and streaming. One Node 26 process running Fastify 5, compiled by `tsc`, with downloads and the prune scheduler in the same process. The only component that touches the database, the media root, or yt-dlp, and it does not serve the web client. Its source is four top-level folders, `app/`, `features/`, `shared/`, and `platform/`, whose boundaries are checked rather than agreed. See [The server stack](adr/0006-the-server-stack.md) and [The server's folder boundaries](adr/0012-the-servers-folder-boundaries.md).
- `apps/web` - React 19.3 and Vite 8 SPA (TanStack Router, TanStack Query, Zustand, SCSS modules, `@tabler/icons-react` for glyphs), with one global audio element and the Media Session API. Served by a dedicated nginx container that is the single public origin and reverse-proxies `/api` and `/healthz` to the server. See [The web stack](adr/0007-the-web-stack.md).
- `apps/egress-agent` - the system-scoped host agent that runs yt-dlp in the `playliberty-egress` network namespace. See [The YouTube egress runs in a host network namespace](adr/0002-the-youtube-egress-runs-in-a-host-network-namespace.md).
- `apps/mobile` - Expo SDK 57 React Native app (Expo Router, TanStack Query, Zustand, `expo-audio`, `@tabler/icons-react-native` for glyphs), streaming only. It carries its own per-user Pangolin access token and sends it to the edge. See [The mobile stack](adr/0008-the-mobile-stack.md) and [Mobile provisioning](adr/0010-mobile-provisioning.md).

### The packages

- `packages/contracts` - the Zod schemas that define the `/api/v1` REST surface and the types inferred from them, shared by both clients and the server, so a change to the API breaks the build rather than the user.
- `packages/api-client` - the shared client for the API: one transport, one error type, one hook per endpoint, the bulk sync batch, and the client-side address and credential header builders. It reads the keys, the invalidation and the optimistic patch from `@playliberty/query`; each client supplies only its auth adapter and its sync mutation, so a read or a command cannot drift.
- `packages/query` - the keys, the cache effects, the optimistic patch and its restore, and the library page patchers, so neither client can name a read or undo a write its own way.
- `packages/library` - the library policy both clients share: who may write, the playlist and track action lists, the syncable set, the gallery totals and groups, and the batch busy rule. Action keys and label keys stay here; each app owns the glyphs and controls.
- `packages/player` - the pure player rules: the playable check, the queue order, the shuffle and its leader, the random draw, the refetch merge, the seek bound and the grace before Previous, called by both stores.
- `packages/tokens` - the design values as the single source of truth, with the emitter that writes the flat custom-property stylesheet the web client loads and the module the mobile client reads.
- `packages/ui-foundation` - the shared, non-rendering UI decisions language cannot touch: the track-state chip table and its total, the stream verdict, the cover chain selector, the share mark state, the curve to `Easing.bezier` argument mapping, the sleeve hue, and the track state tone.
- `packages/i18n` - the shared localization: the `en` and `fr` catalogs, the hand-rolled runtime, the locale resolution, the formatters, the failure sentences, the track-link notices, the egress vocabulary and the React binding, consumed by the web client and the mobile client.
- `packages/youtube` - the single seam around yt-dlp and source metadata. No other module shells out to yt-dlp or parses YouTube.

### The stores

One SQLite database and one media root, both owned by the server.

- The database holds accounts, playlists, tracks, associations, suppressions, shares, and sync runs, in one SQLite file opened with `better-sqlite3` and Drizzle. A playlist carries its provider, its source playlist id, an optional server-only cover path, and the cover version the contract exposes (`coverUpdatedAt`); a track carries its provider and video id. Only the server process writes it, under WAL with a busy timeout.
- The media root holds `media/<ab>/<videoId>.<ext>`, `thumbnails/<ab>/<videoId>.jpg` and `covers/<playlistId>-<token>.webp`. Audio and thumbnails are sharded by the first two characters of the video id; a cover is named by its playlist and a random token. Stored audio is faststart, so a browser can seek without fetching the file tail.
- Audio deduplication is server-wide: one file per video id, referenced by every association, across every account. Covers are not deduplicated: a playlist holds one custom cover file per version.
- The store is server-wide, so a track survives as long as any association references it.

### YouTube

The only external service, reached through yt-dlp behind the `packages/youtube` adapter. Read during sync for source membership and metadata, and during download for audio. Use is personal, private, and rate-limited; see the product non-goals.

### The edge

nginx serves the web client and proxies `/api` and `/healthz` to the server. It is the single public origin on `pangolin_frontend`; the server is never reached by the browser or the phone directly. nginx forwards the Pangolin `Remote-*` headers and the client's `X-PlayLiberty-Client` header upstream, and the server enforces both.

Pangolin authenticates the browser with a session and the mobile app with a per-user access token; in both cases Badger strips any client-supplied identity headers and injects `Remote-*` from the verified credential. Every request stays behind SSO except the static association file and the mobile app's two auth endpoints; [the Pangolin edge runbook](../deploy/pangolin/README.md#the-bypass-rules) owns the exact bypass paths and the guards that remain. The association file is public because Android verifies it without a session; it names only the package and signing fingerprints.

## Mobile access, end to end

1. The app generates `state` and a PKCE verifier and opens `GET /provision` in an in-app browser.
2. Pangolin SSO authenticates the browser; the server sees `Remote-User` and mints a single-use, 60-second code bound to the user, the redirect URI, and the PKCE challenge, then redirects to the app.
3. The app posts the code and verifier to `POST /auth/exchange`, which verifies PKCE, consumes the code atomically, and mints a short-lived per-user Pangolin access token plus a refresh family.
4. The app stores one credential record: the access pair with a local deadline, and the refresh token. Before the access token lapses it renews silently at `POST /auth/refresh`, which rotates the pair. A replayed consumed token inside a 30-second grace window gets the same pair; a replay later revokes the family.
5. Requests carry the access pair as `P-Access-Token-Id` plus `P-Access-Token`; Badger injects `Remote-*` and the origin behaves exactly as it does for the browser. Sign-out asks the server to revoke the family, then clears the device, best effort.

## Sync, end to end

1. A client sends a playlist URL or a single video URL to the server, authenticated by identity forwarded through Pangolin, with the client header every mutation must carry.
2. The server creates a Synced playlist recording its provider and source playlist id, and a sync run starts. Re-pasting a known source returns the existing playlist instead of creating a duplicate.
3. The adapter reads the source membership in one `--flat-playlist` pass, falling back to a single video's details only when a field is missing.
4. The sync reconciles it: a new video id becomes a track with `fileStatus: pending`; a known id is left alone; a video missing from the source marks its track `sourceStatus: removed` (retention); suppressed videos are skipped.
5. The in-process worker downloads pending tracks through yt-dlp with a configurable concurrency cap, into a temp file that is atomically renamed on success, moving each track from `pending` to `downloading` to `stored`, or to `failed` (retried on the next sync). The `track` rows are the queue; there is no jobs table.
6. The sync run records its counts; the playlist's `lastSyncedAt` and counts update. A sync never writes, replaces or clears the custom cover path or version.
7. A weekly job prunes tracks with zero associations and sweeps unreferenced cover files older than an hour.

## Stream, end to end

1. The web player or the mobile player requests `GET /api/v1/tracks/{id}/stream`, which nginx proxies to the server. The mobile request carries the Pangolin token and the audio source's auth headers.
2. The server authorizes it: the account must own, collaborate on, or hold a share on a playlist that associates the track.
3. The server serves the stored file through `@fastify/static`, which provides `Range`, `ETag`, conditional GET, and `Content-Type: audio/mp4`. There is no audio transcoding and no download endpoint.

## Layer boundaries (normative)

- Packages must never import applications. Enforced by the `no-apps-import` rule in `.dependency-cruiser.cjs`.
- Cycles are forbidden (`no-circular`); orphan modules warn (`no-orphans`).
- The server's four top-level folders are a dependency order, not a naming convention. `app/` is the composition root and the request pipeline, `features/` holds one folder per domain module, `shared/` holds cross-cutting code no feature owns, and `platform/` holds the resources features sit on. `platform/` and `shared/` must not import `features/`, and only `app/buildApp.ts` may import a route registrar. Both are enforced by rules in `.dependency-cruiser.cjs`, because a folder layout nothing checks is a suggestion.
- Raw SQL lives in `platform/database/` and in `shared/access/`, and nowhere else. Everywhere else goes through Drizzle, so the schema stays the one description of the storage. Enforced by the `no-restricted-syntax` override in `eslint.config.js`, which exists because a `.prepare()` call is a member expression and not an import, so dependency-cruiser cannot see it.
- Only the server touches the database and the media root, and only `packages/youtube` invokes yt-dlp. Clients reach all of it through the API.
- Every mutating API request carries `X-PlayLiberty-Client` and passes the `Origin` and `Sec-Fetch-Site` checks. Never mutate on `GET`.
- Only the paths in the [Pangolin edge runbook](../deploy/pangolin/README.md#the-bypass-rules) are exempt from Pangolin SSO; every other path stays behind it.
- Workspace dependencies use `workspace:*` and mirror their source paths in `tsconfig.depcruise.json`. The workspace pins one React and one React Native version.
- The application and package scope is `@playliberty/*`.

## Where things live

- `apps/server/src/main.ts` - the server entry point: load config, open the database, migrate, build the app, listen.
- `apps/server/src/app/` - the composition root and the request pipeline. `buildApp.ts` is the only module that knows every feature exists, `hooks/identity/` resolves the forwarded identity into an account, `hooks/csrf/` holds the mutating-request checks, `health/` answers `/healthz` and `/readyz`, and `testing/createTestContext.ts` builds the real app over a temporary database and media root.
- `apps/server/src/features/` - one folder per domain module, each holding its own routes, its service, and its contracts: `accounts`, `playlists`, `tracks`, `shares`, `sync`, `downloads`, `prune`. A module split across two or more files is grouped in a folder, a role such as `routes/` or `service/` or one named after the module, and a single-file module stays flat.
- `apps/server/src/shared/` - cross-cutting code no feature owns. `context.ts` is the `AppContext` every feature receives, `problem.ts` is the problem document and the two ways a request produces one, and `access/` is the playlist and track authorisation rules.
- `apps/server/src/platform/` - the resources features sit on, with no domain knowledge: `config/`, `database/`, `media/`, and `jobs/`, where `jobs/` owns the timing and the stop handle of a background job and the feature owns what a tick does.
- `apps/server/Containerfile`, `apps/web/Containerfile`, `compose.yaml`, and `deploy/` - the server and web images, the dev stack, and the production units: the user-scoped web pod and the system-scoped egress agent.
- `apps/egress-agent/src/` - the host agent: the pool reader, the switch and check modules, the WireGuard and process helpers, the HTTP-on-Unix-socket server, and the remembered active state.
- `deploy/systemd/playliberty-egress.service` - the system unit that creates the namespace and runs the agent inside it.
- `deploy/egress/` - the idempotent namespace up/down scripts, the run wrapper, and the environment example.
- `docs/runbooks/egress-agent.md` - the host install, verification and reboot runbook.
- `apps/web/src/` - the web SPA, views under `src/views/` and shared pieces under `src/shared/`. A module split across two or more files is one folder named after it, holding the module, its test and its stylesheet; a single-file module stays flat.
- `apps/web/deploy/nginx.conf.template` - the static serving and `/api` proxy configuration, rendered by the nginx entrypoint at container start.
- `apps/mobile/src/` and `apps/mobile/app/` - the Expo app, routes and feature modules.
- `e2e/web/` - the Playwright journeys: specs, support, per-worker server and web stacks, and the parallel runner.
- `e2e/mobile/` - the Maestro flows, the device-only flow, the harness shell, the committed fixture loader and the Maestro runner.
- `e2e/shared/` - the scenario contract and the playlist and video URL builders both suites use.
- `packages/contracts/src/` - the API Zod schemas and inferred types.
- `packages/youtube/src/` - the yt-dlp adapter.
- `scripts/validate-tsconfig-paths.cjs` - keeps `tsconfig.depcruise.json` paths aligned with the workspace.
- `deploy/build-production-deployment.mjs` - the production build command behind `pnpm deploy:build-for-production`: it builds the `:latest` images, creates `/srv/playliberty`, checks the unit's Node, validates the egress pool, adds the AppArmor local rules when present, allows its endpoints through UFW when UFW is active, extracts the image's yt-dlp, and ensures the three Podman secrets. It never installs or starts the unit.
- `.dependency-cruiser.cjs` - layer and dependency rules, run on commit.
- `docs/` - product, domain, architecture, and decisions.
- `docs/tracker/tasks/` - the stack tasks and the scaffold tasks.

## Deployment shapes

- Local development: `pnpm install`, then `pnpm run build` or `pnpm run watch`. The Vite dev server proxies `/api` to the running server; the mobile app runs as a development build against the public origin.
- Production: private, behind the Pangolin authenticating edge. The nginx origin serves the SPA and proxies the API to the server over the pod-local loopback; the concrete network and container rules live in [Deployment behind the Pangolin edge](adr/0001-deployment-behind-the-pangolin-edge.md). The mobile app is distributed as a signed, sideloaded Android APK; a development build is debug-signed, so a release installs over it only after an uninstall (spec `32`). The server and web `Containerfile`s, the dev `compose.yaml`, and the production units exist: the user-scoped `deploy/quadlet/playliberty-web.kube` runs one pod with the nginx front and the server backend, where only the front is reachable on the edge network, and the system-scoped `deploy/systemd/playliberty-egress.service` runs the YouTube egress in its own namespace. The pod mounts `/run/playliberty` read-only for the agent socket. The host is prepared by `pnpm deploy:build-for-production`, which builds the images, creates `/srv/playliberty`, prepares the egress host, and ensures `playliberty_edge_assertion`, `playliberty_public_origin` and the optional `pangolin_admin_user`. The unit maps the deploying user to container UID 1000 with `UserNS=keep-id:uid=1000,gid=1000`. `06-scaffold-mobile` built the mobile app and `07-provision-mobile-access` the provisioning flow and the edge bypass.
- Clients: the web client is served through the edge; the mobile client carries its own per-user token and streams through the same edge.

## Decisions

Non-obvious choices are recorded in [docs/adr/](adr/). Read the ADR that touches what you are changing before you change it.
