# 09: Gate the mobile client on the role

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`02`](02-read-the-role-from-pangolin.md), [`04`](04-prototype-the-blocked-action.md), [`05`](05-make-the-shared-action-list-role-aware.md).

## What to build

The mobile library, playlist detail, track rows and account sheet draw only the actions the role allows, using the prototype's pattern. The account sheet shows the role label. A 403 refreshes `GET /me` and shows the problem.

## Outcome

The mobile client reads the role from `GET /me` and uses the variant B pattern:

- The gallery passes the role to `playlistActionsFor`. `lockedPlaylistActionsFor` adds the member rows a demo loses as disabled sheet rows, with `demo.manageReason` under them. Pin and Sync stay enabled.
- The add row stays in the gallery dial, disabled, with `demo.createReason`; the sync row stays enabled. The empty gallery's add is disabled with the same reason.
- The detail passes the role to `trackActionsFor`. `lockedTrackActionsFor` adds Retry, Fetch whole and Remove as disabled rows with `demo.trackReason`; Copy link stays enabled.
- The detail's add track row stays in the dial, disabled, with `demo.addReason`; Sync stays enabled.
- The detail actions sheet keeps the member rows, locks share, rename, cover, remove cover, share and add, and notes why.
- The library header and the detail identity carry a muted `Demo` label.
- The account sheet shows the role. The demo ceiling is explained at each locked control instead of a repeated matrix.
- The query client's mutation cache invalidates `currentAccountQuery` on a 403, so the next render uses the fresh role.

## Verification

- Mobile unit suite: 563 tests pass, including demo, member and admin rendering.
- Web unit suite: 635 tests pass.
- Server unit suite: 569 tests pass.
- `pnpm run build` and `pnpm run lint:check` pass.

The emulator check with a demo account is not part of this ticket's harness yet: the mobile E2E fixture seeds only the admin and member accounts. The demo journey and its fixture belong to [`11`](11-prove-the-demo-journey-on-mobile.md). The render suite covers the demo, member and admin surfaces in this ticket.
