# 11: Prove the demo journey on mobile

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

The mobile harness now runs one signed-in account through all three roles. `E2E_PANGOLIN_ROLES` is a role map the Pangolin fake reads per request; the harness atomically moves `dev-user` between admin, member and demo between flow groups. The clean fixture seeds `ci-demo` as demo beside `dev-user` and `ci-partner`, and the checker expects it.

- The admin group runs the existing 17 flows with the role tags excluded. The egress journeys still reach the console.
- `flows/role-member.yaml` proves the member's add row, owner menu, header sync and track removal are enabled, and no egress door exists.
- `flows/role-demo.yaml` proves the demo's account sheet names the role, create is locked, the partner's shared playlist is played, pinned, synced and its track link copied, add is locked, and the owner menu locks share, rename, cover and delete.
- `scripts/prepare-shared-playlist.mjs` seeds the partner's write-shared playlist with a stored and a failed track.
- `scripts/assert-demo-ceiling.mjs` attempts create, rename, delete, remove cover, share, add, remove, retry and fetch whole through the demo's edge identity; each must answer 403.

The harness runs every role group even if an earlier group fails, then exits with the first failing status, so a late role failure stays visible.

Verification: the Maestro mobile suite ran admin 17/17, member 1/1 and demo 1/1; the demo API ceiling refused every write; the fixture check passed; `pnpm run build` and `pnpm run lint:check` passed. The suite passed with a cold-start prewarm present, which was then removed at the owner's request; it only warmed the first launch and owned no role behavior.
