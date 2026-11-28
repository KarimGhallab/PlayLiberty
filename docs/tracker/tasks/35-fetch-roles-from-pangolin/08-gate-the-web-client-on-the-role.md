# 08: Gate the web client on the role

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

The web client reads the role from `GET /me` and uses the variant B pattern:

- The library and detail pass the role to `playlistActionsFor`. `lockedPlaylistActionsFor` adds the member rows a demo loses as disabled menu items, and `Menu` draws the `demo.manageReason` under them.
- The track row passes the role to `trackActionsFor`. `lockedTrackActionsFor` adds Retry, Fetch whole and Remove as disabled menu items with `demo.trackReason`; Copy link stays enabled.
- Create and Add track stay in place, disabled, with `demo.createReason` and `demo.addReason`. The empty gallery and the floating add use the same locked state.
- Sync stays enabled for an owner or write share. Sort and skip remain disabled through the role-aware write check.
- The web header has no account icon or account dialog. A demo keeps one plain muted-accent `Demo` label; the demo ceiling is explained at each locked control instead of a repeated matrix.
- The query client's mutation cache invalidates `currentAccountQuery` on a 403, so the next paint uses the fresh role.
- A member keeps today's controls. An admin keeps today's controls and the egress door.
