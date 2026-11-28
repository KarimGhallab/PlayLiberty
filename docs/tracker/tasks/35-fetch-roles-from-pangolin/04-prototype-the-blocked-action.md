# 04: Prototype the blocked-action presentation

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** None. Can start immediately.

## What to build

A prototype decides how a blocked action appears to a demo user. It can be hidden, disabled with a reason, or absent. The prototype records the copy and the placement for the library, the playlist detail, the track rows, the account sheet and the mobile screens. The client tickets consume the decision.

The demo matrix is [spec 35's](../../specs/35-fetch-roles-from-pangolin.md#the-demo-ceiling); the prototype applies it.

## Outcome

The prototype is a standalone page under [`prototype/`](prototype/). It changes no client code.

Run it from the repository root:

```sh
python3 -m http.server 4173 --directory docs/tracker/tasks/35-fetch-roles-from-pangolin/prototype
```

Open `http://127.0.0.1:4173/blocked-action.html?variant=B`. The bottom bar and the arrow keys cycle `A`, `B` and `C`. Add `&lang=fr` for French. The page states the fixed matrix and draws the web library, web detail, track rows, account surface and the mobile library, actions sheet, track sheet and account sheet.

Three structurally different variants:

- **A - Absent + banner.** Blocked controls are not drawn. A banner at the head of the library and the detail names what a demo can do. The account sheet repeats the limits.
- **B - Disabled + reason.** Every blocked control keeps its place, takes a lock and a reason in its menu or sheet. The account sheet explains why the controls are disabled.
- **C - One limits door.** Blocked controls are not drawn. A `Demo limits` chip opens one sheet, and the account sheet carries the same door. The limits sheet is the only place the reasons live.

## Decision

**Variant B wins: controls stay, disabled with a reason.**

A blocked action is **drawn in its normal place, disabled, with a lock glyph and a visible reason**. It never works. A demo sees the same surface a member sees, with the blocked controls locked, so the role ceiling is legible without hunting for an explanation.

Placement:

- Web library: the create control stays, disabled, with the reason below it. The tile menu keeps rename and delete as locked rows with a reason footer.
- Web detail: the manage control stays. Its menu keeps rename, delete, set cover, remove cover and share as locked rows with a reason footer. Add track stays disabled with a reason below the toolbar.
- Track row menu: remove, retry and fetch whole stay as locked rows with a reason footer.
- Mobile library: the add row stays in the dial, disabled, with the reason under it. The sync row stays enabled. The floating control keeps its plus because the dial still contains a working sync row.
- Mobile card menu: rename and delete stay as locked rows with a reason footer.
- Mobile detail actions sheet: sync and pin stay enabled. Rename, delete, cover, remove cover, share and add stay as locked rows with reasons.
- Mobile track sheet: play and copy stay enabled. Remove, retry and fetch whole stay as locked rows with a reason.
- Account sheet: the role reads `Demo`, then a `Why are controls disabled?` section explains the rule and repeats the allowed and blocked lists.
- Library and detail headers carry a muted `Demo` label. It is a reminder, not a door.

Why B:

- A demo can see what a member can do. The ceiling is explainable in place instead of hidden behind a global sheet.
- The reason is written where the control would be used. A demo reading the tile menu or the track sheet does not have to leave the context.
- The allowed actions keep their normal places, so the reduced set reads as a locked subset, not a different app.
- Tradeoff: disabled controls add clutter and, on a phone, dead targets. The lock, the dimmed state and the visible reason keep the control honest. The account sheet carries the full rule so the repeated inline reasons stay short.

A and C remain in the prototype for comparison. If the reviewer prefers another, change this section before tickets 08 and 09 start.

## Copy

The source of truth for both languages is [`prototype/copy.js`](prototype/copy.js). Use a `demo.*` namespace for the new strings. The role label uses the existing `account.demo` key.

Surface-level reasons:

| Key                 | English                                                                                            | French                                                                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `demo.createReason` | Demo accounts cannot create playlists.                                                             | Un compte démo ne peut pas créer de playlist.                                                                                            |
| `demo.manageReason` | Demo accounts cannot rename, delete, cover or share this playlist.                                 | Un compte démo ne peut pas renommer, supprimer, couvrir ou partager cette playlist.                                                      |
| `demo.addReason`    | Demo accounts cannot add tracks.                                                                   | Un compte démo ne peut pas ajouter de piste.                                                                                             |
| `demo.trackReason`  | Demo accounts cannot remove, retry or fetch a whole video.                                         | Un compte démo ne peut pas retirer, relancer ou récupérer une vidéo entière.                                                             |
| `demo.menuReason`   | Locked for demo                                                                                    | Verrouillé pour le compte démo                                                                                                           |
| `demo.why`          | Why are controls disabled?                                                                         | Pourquoi les contrôles sont-ils désactivés ?                                                                                             |
| `demo.whyBody`      | The controls stay in place so a demo can see what a member can do. A member or admin can use them. | Les contrôles restent en place pour qu’un compte démo voie ce qu’un membre peut faire. Un membre ou un administrateur peut les utiliser. |
| `demo.allowed`      | Available to a demo                                                                                | Disponible pour un compte démo                                                                                                           |
| `demo.blocked`      | Not available to a demo                                                                            | Indisponible pour un compte démo                                                                                                         |

Allowed actions:

| Action          | English label   | English reason                                   | French label               | French reason                                            |
| --------------- | --------------- | ------------------------------------------------ | -------------------------- | -------------------------------------------------------- |
| Play            | Play            | Every playlist you can open.                     | Lire                       | Chaque playlist que vous pouvez ouvrir.                  |
| Pin             | Pin             | Visibility alone grants the pin.                 | Épingler                   | La visibilité suffit pour épingler.                      |
| Copy track link | Copy track link | Any track row, including a link to one track.    | Copier le lien de la piste | Toute ligne de piste, avec un lien vers une seule piste. |
| Sync            | Sync            | Owned playlists and playlists shared with write. | Synchroniser               | Les playlists possédées et celles partagées en écriture. |

Blocked actions:

| Action      | English label         | English reason                                   | French label                      | French reason                                                    |
| ----------- | --------------------- | ------------------------------------------------ | --------------------------------- | ---------------------------------------------------------------- |
| Create      | Create a playlist     | Demo accounts cannot create or paste a playlist. | Créer une playlist                | Un compte démo ne peut pas créer ni coller une playlist.         |
| Rename      | Rename a playlist     | Demo accounts cannot rename playlists.           | Renommer une playlist             | Un compte démo ne peut pas renommer une playlist.                |
| Delete      | Delete a playlist     | Demo accounts cannot delete playlists.           | Supprimer une playlist            | Un compte démo ne peut pas supprimer une playlist.               |
| Cover       | Set or remove a cover | Demo accounts cannot change a playlist cover.    | Définir ou retirer une couverture | Un compte démo ne peut pas changer la couverture d’une playlist. |
| Share       | Manage shares         | Demo accounts cannot grant or revoke a share.    | Gérer les partages                | Un compte démo ne peut pas accorder ni révoquer un partage.      |
| Add         | Add a track           | Demo accounts cannot add tracks.                 | Ajouter une piste                 | Un compte démo ne peut pas ajouter de piste.                     |
| Remove      | Remove a track        | Demo accounts cannot remove tracks.              | Retirer une piste                 | Un compte démo ne peut pas retirer de piste.                     |
| Retry       | Retry a download      | Demo accounts cannot retry a download.           | Relancer un téléchargement        | Un compte démo ne peut pas relancer un téléchargement.           |
| Fetch whole | Fetch the whole video | Demo accounts cannot fetch a whole video.        | Récupérer la vidéo entière        | Un compte démo ne peut pas récupérer une vidéo entière.          |

The account sheet uses the per-action labels and reasons. The menus and sheets use the short surface-level reason for the group they hold, so a locked row does not repeat a long sentence.

## Placement

| Surface                     | Blocked control                   | What the demo sees                                                                                                                                                              |
| --------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web library header          | Create                            | The create control stays, disabled, with a lock and `demo.createReason` below it. A muted `Demo` label sits in the header.                                                      |
| Web library tile menu       | Rename, delete, cover, share      | The member rows stay. Play, shuffle, pin and sync enabled; rename, delete, cover and share locked, then `demo.manageReason`.                                                    |
| Web detail header           | Rename, delete, cover, share      | Play, shuffle and sync enabled. A locked `Manage playlist` control opens a menu of locked rename, delete, set cover, remove cover and share rows, then `demo.manageReason`.     |
| Web detail toolbar          | Add track                         | A disabled add control with a lock, then `demo.addReason`.                                                                                                                      |
| Web track row menu          | Remove, retry, fetch whole        | Play and copy track link enabled. Remove, retry and fetch whole locked rows, then `demo.trackReason`.                                                                           |
| Web account surface         | All blocked actions               | The role, `demo.why`, `demo.whyBody`, then the allowed and blocked lists.                                                                                                       |
| Mobile library dial         | Create                            | The add row stays, disabled, with `demo.createReason`. The sync row stays enabled. The floating control keeps the plus glyph.                                                   |
| Mobile library card menu    | Rename, delete, cover, share      | The member rows stay. Play, shuffle, pin and sync enabled; rename, delete, cover and share locked, then `demo.manageReason`.                                                    |
| Mobile detail actions sheet | Rename, delete, cover, share, add | Sync stays enabled. Rename, delete, cover, remove cover, share and add locked rows, with `demo.manageReason` and `demo.addReason`. Pin is the library menu's, not the detail's. |
| Mobile track sheet          | Remove, retry, fetch whole        | Play and copy track link enabled. Remove, retry and fetch whole locked rows, then `demo.trackReason`.                                                                           |
| Mobile account sheet        | All blocked actions               | The role, `demo.why`, `demo.whyBody`, then the allowed and blocked lists.                                                                                                       |

Every locked control is non-interactive, dimmed, and carries a lock glyph. A reason is always visible next to the group of locked controls. A blocked control is never offered as a working control.

A 403 from a guarded action keeps the existing problem surface. The client still invalidates `GET /me` as the spec says.

The task's fixed matrix has nine writes. The server also refuses the sort and skip settings because they are playlist writes. The prototype does not draw them because the task matrix does not name them. Tickets 08 and 09 must not leave them working for a demo; either disable them with the same lock and a reason or omit them. Do not invent their copy in this ticket.

## What tickets 08 and 09 consume

- Use `playlistActionsFor` and `trackActionsFor` to know the allowed keys.
- For a blocked key, draw the control in place, disabled, with a lock and the surface-level reason. Do not wire its handler.
- Keep the create control, the add track control, the add dial row and the manage menu, so the demo can see the member surface.
- Keep the mobile floating control as the add door with the plus; the sync row stays enabled inside the dial.
- Add the muted `Demo` label to the library header and the detail header.
- Add the account sheet section `demo.why` and `demo.whyBody`, then the allowed and blocked lists. The web client gets its account surface in ticket 08.
- Keep the 403 path on the existing problem surface and invalidate `GET /me`.

## Acceptance criteria

- [x] The prototype covers every blocked demo action on the web and on mobile.
- [x] The pattern states how a blocked action appears and where the reason is written.
- [x] The copy is in English and French.
- [x] The decision is recorded where the client tickets can read it.
- [x] No client code changes in this ticket.

## Verification

The prototype was opened at `?variant=A`, `B` and `C`, in English and French. The bottom bar and the arrow keys updated the URL and the variant label. The chosen B surfaces were checked against the demo matrix: the disabled create control and reason, the tile menu, the detail manage menu, the add control, the track menu, the mobile dial, the detail actions sheet, the track sheet and the account sheet. B is the default variant now.

See [`35-fetch-roles-from-pangolin`](../../specs/35-fetch-roles-from-pangolin.md).
