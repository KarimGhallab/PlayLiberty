# 01: One seam for access and the Role read

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** None. Can start immediately.

## Outcome

`shared/access/entry` exposes one `Access` object: `createEntry({ database, roleSource })` with `readRole`, `roleEntry`, `playlistRoleEntry` and `trackRoleEntry`. The Role source is a port. `shared/access/roleSource/pangolinRoleSource` owns the Pangolin mapping and the audit, and `shared/access/createAccess` wires it.

Every guarded route now names the action and the handler. The egress uses the same entry and `sendHiddenRoleEntryRefusal`, which keeps its not-found mask. `/me` reads the Role through the seam and sends the unavailable refusal itself. The old `roleEntry`, `playlistRoleEntry` and `trackRoleEntry` reader parameters and the reply-writing wrapper are gone, and `features/accounts/roleGuard.ts` is deleted.

The pure `playlistEntry` and `trackEntry` checks stay for the services that use them. The Role mapping, the access-before-Role order and the audit lines are unchanged.

Verification: `pnpm run build`, `pnpm run lint:check`, and `pnpm run test:unit` pass. The server suite ran 587 tests, including the entry, egress, account and identity suites.
