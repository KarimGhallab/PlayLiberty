# 08: Gate the web client on the role

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`02`](02-read-the-role-from-pangolin.md), [`04`](04-prototype-the-blocked-action.md), [`05`](05-make-the-shared-action-list-role-aware.md).

## What to build

The web library, playlist detail, track rows and header draw only the actions the role allows, using the prototype's pattern. The header shows the role label for a demo. A 403 from a guarded action refreshes `GET /me` and shows the problem.

## Outcome

The web client reads the role from `GET /me` and uses the variant B pattern:

- The library and detail pass the role to `playlistActionsFor`. `lockedPlaylistActionsFor` adds the member rows a demo loses as disabled menu items, and `Menu` draws the `demo.manageReason` under them.
- The track row passes the role to `trackActionsFor`. `lockedTrackActionsFor` adds Retry, Fetch whole and Remove as disabled menu items with `demo.trackReason`; Copy link stays enabled.
- Create and Add track stay in place, disabled, with `demo.createReason` and `demo.addReason`. The empty gallery and the floating add use the same locked state.
- Sync stays enabled for an owner or write share. Sort and skip remain disabled through the role-aware write check.
- The web header has no account icon or account dialog. A demo keeps one plain muted-accent `Demo` label; the demo ceiling is explained at each locked control instead of a repeated matrix.
- The query client's mutation cache invalidates `currentAccountQuery` on a 403, so the next paint uses the fresh role.
- A member keeps today's controls. An admin keeps today's controls and the egress door.

## Verification

- Web unit suite: 635 tests pass.
- Server unit suite: 569 tests pass.
- Mobile unit suite: 563 tests pass.
- `pnpm run build` and `pnpm run lint:check` pass.
- Browser check with a local demo account (`DEV_USER_ROLE=demo`): the library shows the disabled create control and reason, the tile menu locks share/rename/cover/delete and notes why, Pin and Sync work, the header shows the `Demo` label without an account icon, the detail locks Add track and the track removal, and Sync the playlist stays enabled.
- Web E2E suite: 47 journeys pass.
