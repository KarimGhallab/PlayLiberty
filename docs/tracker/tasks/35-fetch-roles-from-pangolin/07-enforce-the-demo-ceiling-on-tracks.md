# 07: Enforce the demo ceiling on tracks

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

Track curation uses the same `roleCeiling` matrix. Adding a video is refused for a demo before the source is read. Retry and fetch-whole use the access-first track helper, so a demo with a holding write share answers 403, while a demo with no write access still gets not-found. Track removal uses the playlist write check and the curation action.

The demo tests prove add creates no track or association, and retry and fetch-whole leave the failed track unchanged. Member and admin behavior is unchanged.

Verified with the server suite (569 tests), `pnpm run build`, `pnpm run lint:check`, and the web E2E suite (47 journeys).

See [`35-fetch-roles-from-pangolin`](../../specs/35-fetch-roles-from-pangolin.md).
