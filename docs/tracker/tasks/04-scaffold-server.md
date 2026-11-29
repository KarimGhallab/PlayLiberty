# Scaffold the server skeleton

**Status:** resolved
**Labels:** `enhancement`

## Outcome

`packages/contracts` holds the Zod schemas, `packages/youtube` the URL validator, argument builders, spawn wrapper and faststart remux, and `apps/server` the Fastify app: Zod config, the Drizzle schema with seven tables and a committed migration, the forwarded-header auth hook with fail-closed provisioning, the CSRF guard, health and readiness, the `/api/v1` surface with `501` placeholders plus the real stream and thumbnail routes, the no-op download worker, the prune scheduler and the startup sweep, and the Containerfile, dev compose and production Quadlet unit. See [`The server stack`](../../adr/0006-the-server-stack.md), [`The server's folder boundaries`](../../adr/0012-the-servers-folder-boundaries.md) and [`ARCHITECTURE.md`](../../ARCHITECTURE.md).
