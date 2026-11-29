# Scaffold the web client skeleton

**Status:** resolved
**Labels:** `enhancement`

## Outcome

`apps/web` exists and builds, lints, tests, serves and runs in an nginx container. It realizes [`The web stack`](../../adr/0007-the-web-stack.md)'s shape and writes no feature behavior: TanStack Router at `/` and `/playlists/$playlistId`, a placeholder `GET /api/v1/playlists` read through TanStack Query, the same-origin API client with the client header on mutations and the re-auth navigation on `401`, the Zustand player store with an order-preserving `replaceQueue` and sessionStorage persistence, one global audio element with feature-detected Media Session, SCSS modules over `@playliberty/tokens/tokens.css`, and Vitest/RTL/MSW tests. See [`The web stack`](../../adr/0007-the-web-stack.md) and [`Mutating requests carry a client header and pass origin checks`](../../adr/0011-mutating-requests-carry-a-client-header-and-pass-origin-checks.md).
