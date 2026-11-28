# 04: Prototype the blocked-action presentation

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

The prototype chose variant B, and it was removed once tickets `08` and `09` consumed it. The decision and the placement below are its record; the strings are `packages/i18n`'s, under the four `demo.*` reason keys.

## Decision

**Variant B wins: controls stay, disabled with a reason.**

A blocked action is drawn in its normal place, disabled, with a lock glyph and a visible reason. It never works. A demo sees the same surface a member sees, with the blocked controls locked, so the role ceiling is legible without hunting for an explanation.

Why B:

- A demo can see what a member can do. The ceiling is explainable in place instead of hidden behind a global sheet.
- The reason is written where the control would be used. A demo reading the tile menu or the track sheet does not have to leave the context.
- The allowed actions keep their normal places, so the reduced set reads as a locked subset, not a different app.
- Tradeoff: disabled controls add clutter and, on a phone, dead targets. The lock, the dimmed state and the visible reason keep the control honest; the account surface names the role, and the reasons stay short because each is written once per group.

## Placement

| Surface                     | Blocked control                   | What the demo sees                                                                                                                                                              |
| --------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web library header          | Create                            | The create control stays, disabled, with a lock and `demo.createReason` below it. A muted `Demo` label sits in the header, with no account icon or account dialog.              |
| Web library tile menu       | Rename, delete, cover, share      | The member rows stay. Play, shuffle, pin and sync enabled; rename, delete, cover and share locked, then `demo.manageReason`.                                                    |
| Web detail header           | Rename, delete, cover, share      | Play, shuffle and sync enabled. A locked `Manage playlist` control opens a menu of locked rename, delete, set cover, remove cover and share rows, then `demo.manageReason`.     |
| Web detail toolbar          | Add track                         | A disabled add control with a lock, then `demo.addReason`.                                                                                                                      |
| Web track row menu          | Remove, retry, fetch whole        | Play and copy track link enabled. Remove, retry and fetch whole locked rows, then `demo.trackReason`.                                                                           |
| Mobile library dial         | Create                            | The add row stays, disabled, with `demo.createReason`. The sync row stays enabled. The floating control keeps the plus glyph.                                                   |
| Mobile library card menu    | Rename, delete, cover, share      | The member rows stay. Play, shuffle, pin and sync enabled; rename, delete, cover and share locked, then `demo.manageReason`.                                                    |
| Mobile detail actions sheet | Rename, delete, cover, share, add | Sync stays enabled. Rename, delete, cover, remove cover, share and add locked rows, with `demo.manageReason` and `demo.addReason`. Pin is the library menu's, not the detail's. |
| Mobile track sheet          | Remove, retry, fetch whole        | Play and copy track link enabled. Remove, retry and fetch whole locked rows, then `demo.trackReason`.                                                                           |
| Mobile account sheet        | All blocked actions               | The role. The ceiling is explained at each locked control, not in a repeated matrix.                                                                                            |

Every locked control is non-interactive, dimmed, and carries a lock glyph. A reason is always visible next to the group of locked controls. A blocked control is never offered as a working control.

A 403 from a guarded action keeps the existing problem surface. The client still invalidates `GET /me` as the spec says.

## Copy

The strings are `packages/i18n/src/en.ts` and `fr.ts`, under `demo.createReason`, `demo.manageReason`, `demo.addReason` and `demo.trackReason`. A locked group carries its surface-level reason. Sort and skip are playlist writes, so the role-aware write check disables them without copy of their own.
