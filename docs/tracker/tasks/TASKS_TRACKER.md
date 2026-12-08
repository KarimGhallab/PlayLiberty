# Tasks

Actionable tickets with blocking edges, written by `/to-tickets`. One file per ticket, named `NN-slug.md` and numbered in creation order.

## Tickets

| Ticket                                                                                                                      | Status | Blocked by                                                                                               | Blocks                                                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| [`01-define-server-stack`](01-define-server-stack.md)                                                                       | done   | none                                                                                                     | none                                                                                                                        |
| [`02-define-web-stack`](02-define-web-stack.md)                                                                             | done   | none                                                                                                     | none                                                                                                                        |
| [`03-define-mobile-stack`](03-define-mobile-stack.md)                                                                       | done   | none                                                                                                     | none                                                                                                                        |
| [`04-scaffold-server`](04-scaffold-server.md)                                                                               | done   | none                                                                                                     | none                                                                                                                        |
| [`05-scaffold-web`](05-scaffold-web.md)                                                                                     | done   | none                                                                                                     | none                                                                                                                        |
| [`06-scaffold-mobile`](06-scaffold-mobile.md)                                                                               | done   | none                                                                                                     | [`07`](07-provision-mobile-access.md)                                                                                       |
| [`07-provision-mobile-access`](07-provision-mobile-access.md)                                                               | done   | [`06`](06-scaffold-mobile.md)                                                                            | none                                                                                                                        |
| [`08-define-design-system`](08-define-design-system.md)                                                                     | done   | none                                                                                                     | [`09`](09-design-scheme-and-components.md)                                                                                  |
| [`09-design-scheme-and-components`](09-design-scheme-and-components.md)                                                     | done   | none                                                                                                     | [`10`](10-build-design-foundation.md)                                                                                       |
| [`10-build-design-foundation`](10-build-design-foundation.md)                                                               | done   | [`09`](09-design-scheme-and-components.md)                                                               | [`05`](05-scaffold-web.md), [`06`](06-scaffold-mobile.md)                                                                   |
| [`11-form-controls`](11-form-controls.md)                                                                                   | done   | none                                                                                                     | none                                                                                                                        |
| [`12-rename-refresh-route-to-sync`](12-rename-refresh-route-to-sync.md)                                                     | done   | none                                                                                                     | none                                                                                                                        |
| [`13-settle-the-screen-inventory`](13-settle-the-screen-inventory.md)                                                       | done   | none                                                                                                     | none                                                                                                                        |
| [`14-expose-the-last-sync-run`](14-expose-the-last-sync-run.md)                                                             | done   | none                                                                                                     | none                                                                                                                        |
| [`15-add-track-count-to-playlists`](15-add-track-count-to-playlists.md)                                                     | done   | none                                                                                                     | none                                                                                                                        |
| [`16-design-the-library`](16-design-the-library.md)                                                                         | done   | none                                                                                                     | none                                                                                                                        |
| [`17-design-the-playlist-detail`](17-design-the-playlist-detail.md)                                                         | done   | none                                                                                                     | none                                                                                                                        |
| [`18-expose-playlist-access`](18-expose-playlist-access.md)                                                                 | done   | none                                                                                                     | none                                                                                                                        |
| [`19-record-the-items-deliberate-actions`](19-record-the-items-deliberate-actions.md)                                       | done   | none                                                                                                     | none                                                                                                                        |
| [`20-context-the-row-controls-and-trap-focus`](20-context-the-row-controls-and-trap-focus.md)                               | done   | none                                                                                                     | none                                                                                                                        |
| [`21-harden-the-library-edges`](21-harden-the-library-edges.md)                                                             | done   | none                                                                                                     | none                                                                                                                        |
| [`22-settle-the-narrow-width-and-refusal-copy`](22-settle-the-narrow-width-and-refusal-copy.md)                             | done   | none                                                                                                     | none                                                                                                                        |
| [`23-polish-the-library-after-the-fixes`](23-polish-the-library-after-the-fixes.md)                                         | done   | none                                                                                                     | none                                                                                                                        |
| [`24-add-a-track-to-the-web-client`](04-curate-a-playlist/WEB_TICKETS.md)                                                   | done   | none                                                                                                     | none                                                                                                                        |
| [`24-shuffle-starts-playback-and-the-list-mirrors-the-queue`](24-shuffle-starts-playback-and-the-list-mirrors-the-queue.md) | done   | none                                                                                                     | none                                                                                                                        |
| [`25-skip-non-music-parts`](10-skip-non-music-parts/TICKETS.md)                                                             | done   | none                                                                                                     | none                                                                                                                        |
| [`26-keep-the-screens-current`](09-keep-the-screens-current/TICKETS.md)                                                     | done   | none                                                                                                     | none                                                                                                                        |
| [`27-choose-a-language`](11-choose-a-language/TICKETS.md)                                                                   | done   | none                                                                                                     | none                                                                                                                        |
| [`28-guard-the-sync-failure-reason`](28-guard-the-sync-failure-reason.md)                                                   | done   | none                                                                                                     | none                                                                                                                        |
| [`29-sort-and-filter-the-track-list`](12-sort-and-filter-the-track-list/TICKETS.md)                                         | done   | none                                                                                                     | none                                                                                                                        |
| [`30-the-library-as-a-gallery-of-tiles`](30-the-library-as-a-gallery-of-tiles.md)                                           | done   | none                                                                                                     | none                                                                                                                        |
| [`31-the-library-at-phone-width-is-a-card-grid`](31-the-library-at-phone-width-is-a-card-grid.md)                           | done   | none                                                                                                     | none                                                                                                                        |
| [`32-pin-a-playlist`](13-pin-a-playlist/TICKETS.md)                                                                         | done   | none                                                                                                     | none                                                                                                                        |
| [`33-the-touch-targets-and-the-phone-width`](33-the-touch-targets-and-the-phone-width.md)                                   | done   | none                                                                                                     | none                                                                                                                        |
| [`34-one-playlist-read-projection`](34-one-playlist-read-projection.md)                                                     | done   | none                                                                                                     | none                                                                                                                        |
| [`35-one-endpoint-table-both-sides-read`](35-one-endpoint-table-both-sides-read.md)                                         | done   | none                                                                                                     | none                                                                                                                        |
| [`36-one-access-rule-one-module`](36-one-access-rule-one-module.md)                                                         | done   | none                                                                                                     | none                                                                                                                        |
| [`37-one-playable-rule`](37-one-playable-rule.md)                                                                           | done   | none                                                                                                     | none                                                                                                                        |
| [`38-playlist-actions-once-per-page`](38-playlist-actions-once-per-page.md)                                                 | done   | none                                                                                                     | none                                                                                                                        |
| [`39-one-owner-for-seek`](39-one-owner-for-seek.md)                                                                         | done   | none                                                                                                     | none                                                                                                                        |
| [`40-upload-a-playlist-cover`](14-upload-a-playlist-cover/TICKETS.md)                                                       | done   | none                                                                                                     | none                                                                                                                        |
| [`41-prepare-the-production-deployment`](15-prepare-the-production-deployment/TICKETS.md)                                   | done   | none                                                                                                     | none                                                                                                                        |
| [`42-crop-a-playlist-cover`](17-crop-a-playlist-cover/TICKETS.md)                                                           | done   | none                                                                                                     | none                                                                                                                        |
| [`43-tunnel-the-youtube-egress`](16-tunnel-the-youtube-egress/TICKETS.md)                                                   | done   | none                                                                                                     | none                                                                                                                        |
| [`44-one-meaning-for-a-failed-source-read`](44-one-meaning-for-a-failed-source-read.md)                                     | done   | none                                                                                                     | none                                                                                                                        |
| [`45-one-owner-for-the-agent-exchange`](45-one-owner-for-the-agent-exchange.md)                                             | done   | none                                                                                                     | none                                                                                                                        |
| [`46-one-responder-for-a-refusal`](46-one-responder-for-a-refusal.md)                                                       | done   | none                                                                                                     | [`47`](47-the-remaining-refusals-and-the-old-outcomes.md)                                                                   |
| [`47-the-remaining-refusals-and-the-old-outcomes`](47-the-remaining-refusals-and-the-old-outcomes.md)                       | done   | [`46`](46-one-responder-for-a-refusal.md)                                                                | none                                                                                                                        |
| [`48-one-optimistic-frame-and-a-playlist-client`](48-one-optimistic-frame-and-a-playlist-client.md)                         | done   | none                                                                                                     | [`49`](49-clients-for-the-library-account-and-egress.md)                                                                    |
| [`49-clients-for-the-library-account-and-egress`](49-clients-for-the-library-account-and-egress.md)                         | done   | [`48`](48-one-optimistic-frame-and-a-playlist-client.md)                                                 | none                                                                                                                        |
| [`50-share-a-track`](18-share-a-track/TICKETS.md)                                                                           | done   | none                                                                                                     | none                                                                                                                        |
| [`51-the-e2e-projects-own-their-suites`](51-the-e2e-projects-own-their-suites.md)                                           | done   | none                                                                                                     | none                                                                                                                        |
| [`52-a-failed-exit-returns-to-rotation`](52-a-failed-exit-returns-to-rotation.md)                                           | done   | none                                                                                                     | none                                                                                                                        |
| [`53-the-bot-check-reads-as-a-sign-in-challenge`](53-the-bot-check-reads-as-a-sign-in-challenge.md)                         | done   | none                                                                                                     | none                                                                                                                        |
| [`54-a-sync-waits-for-a-listing-slot`](54-a-sync-waits-for-a-listing-slot.md)                                               | done   | none                                                                                                     | [`55`](55-a-batch-add-waits-for-the-same-listing-slot.md), [`56`](56-record-the-listing-gate-in-the-glossary-and-an-adr.md) |
| [`55-a-batch-add-waits-for-the-same-listing-slot`](55-a-batch-add-waits-for-the-same-listing-slot.md)                       | done   | [`54`](54-a-sync-waits-for-a-listing-slot.md)                                                            | [`56`](56-record-the-listing-gate-in-the-glossary-and-an-adr.md)                                                            |
| [`56-record-the-listing-gate-in-the-glossary-and-an-adr`](56-record-the-listing-gate-in-the-glossary-and-an-adr.md)         | done   | [`54`](54-a-sync-waits-for-a-listing-slot.md), [`55`](55-a-batch-add-waits-for-the-same-listing-slot.md) | none                                                                                                                        |
| [`57-a-syncing-playlist-keeps-its-place`](57-a-syncing-playlist-keeps-its-place.md)                                         | done   | none                                                                                                     | none                                                                                                                        |

Tickets `06` and `07` scaffolded the mobile app and provisioned its access. The rest of spec
[`19`](../specs/19-the-mobile-shell.md) is in [`19-the-mobile-shell/TICKETS.md`](19-the-mobile-shell/TICKETS.md),
and `07` is the implementation record of spec [`20`](../specs/20-provision-mobile-access.md); the remaining tickets
are in [`20-provision-mobile-access/TICKETS.md`](20-provision-mobile-access/TICKETS.md).

Feature-scoped ticket sets live in a folder named for their spec or their audit:

- [`01-sync-a-playlist/TICKETS.md`](01-sync-a-playlist/TICKETS.md)
- [`02-store-a-track/TICKETS.md`](02-store-a-track/TICKETS.md)
- [`03-read-a-playlist/TICKETS.md`](03-read-a-playlist/TICKETS.md)
- [`04-curate-a-playlist/TICKETS.md`](04-curate-a-playlist/TICKETS.md) with its web half in [`04-curate-a-playlist/WEB_TICKETS.md`](04-curate-a-playlist/WEB_TICKETS.md)
- [`05-share-a-playlist/TICKETS.md`](05-share-a-playlist/TICKETS.md)
- [`06-prune-orphans/TICKETS.md`](06-prune-orphans/TICKETS.md)
- [`07-play-stored-audio/TICKETS.md`](07-play-stored-audio/TICKETS.md)
- [`08-see-the-library/TICKETS.md`](08-see-the-library/TICKETS.md)
- [`10-skip-non-music-parts/TICKETS.md`](10-skip-non-music-parts/TICKETS.md)
- [`09-keep-the-screens-current/TICKETS.md`](09-keep-the-screens-current/TICKETS.md)
- [`11-choose-a-language/TICKETS.md`](11-choose-a-language/TICKETS.md)
- [`12-sort-and-filter-the-track-list/TICKETS.md`](12-sort-and-filter-the-track-list/TICKETS.md)
- [`13-pin-a-playlist/TICKETS.md`](13-pin-a-playlist/TICKETS.md)
- [`14-upload-a-playlist-cover/TICKETS.md`](14-upload-a-playlist-cover/TICKETS.md).
- [`15-prepare-the-production-deployment/TICKETS.md`](15-prepare-the-production-deployment/TICKETS.md).
- [`17-crop-a-playlist-cover/TICKETS.md`](17-crop-a-playlist-cover/TICKETS.md).
- [`16-tunnel-the-youtube-egress/TICKETS.md`](16-tunnel-the-youtube-egress/TICKETS.md).
- [`18-share-a-track/TICKETS.md`](18-share-a-track/TICKETS.md).
- [`19-the-mobile-shell/TICKETS.md`](19-the-mobile-shell/TICKETS.md).
- [`20-provision-mobile-access/TICKETS.md`](20-provision-mobile-access/TICKETS.md).
- [`21-see-the-library/TICKETS.md`](21-see-the-library/TICKETS.md).
- [`22-read-a-playlist/TICKETS.md`](22-read-a-playlist/TICKETS.md).
- [`23-play-stored-audio/TICKETS.md`](23-play-stored-audio/TICKETS.md).
- [`24-play-in-the-background/TICKETS.md`](24-play-in-the-background/TICKETS.md).
- [`25-curate-a-playlist/TICKETS.md`](25-curate-a-playlist/TICKETS.md).
- [`26-share-a-playlist/TICKETS.md`](26-share-a-playlist/TICKETS.md).
- [`27-sort-and-filter-the-track-list/TICKETS.md`](27-sort-and-filter-the-track-list/TICKETS.md).
- [`28-pin-a-playlist/TICKETS.md`](28-pin-a-playlist/TICKETS.md).
- [`29-set-a-playlist-cover/TICKETS.md`](29-set-a-playlist-cover/TICKETS.md).
- [`30-share-a-track/TICKETS.md`](30-share-a-track/TICKETS.md).
- [`31-manage-the-egress/TICKETS.md`](31-manage-the-egress/TICKETS.md).
- [`32-release-the-android-app/TICKETS.md`](32-release-the-android-app/TICKETS.md).
- [`33-refresh-mobile-access/TICKETS.md`](33-refresh-mobile-access/TICKETS.md).
- [`34-cancel-a-sync/TICKETS.md`](34-cancel-a-sync/TICKETS.md).
- [`35-fetch-roles-from-pangolin/TICKETS.md`](35-fetch-roles-from-pangolin/TICKETS.md).
- [`36-client-crash-reports/TICKETS.md`](36-client-crash-reports/TICKETS.md).
- [`mobile-ui-audit-1/TICKETS.md`](mobile-ui-audit-1/TICKETS.md): the mobile UI audit's 19 tickets, from issue
  [`105`](../issues/105-the-mobile-apps-ui-misses-its-contract.md).
- [`mobile-ui-audit-2/TICKETS.md`](mobile-ui-audit-2/TICKETS.md): the second mobile UI audit's 12 tickets, from issue
  [`106`](../issues/106-the-mobile-ui-still-misses-its-contract.md).
- [`mobile-ui-audit-3/TICKETS.md`](mobile-ui-audit-3/TICKETS.md): the third mobile UI audit's 5 tickets, from issue
  [`107`](../issues/107-five-gaps-remain-in-the-mobile-ui.md).
- [`mobile-ui-critique-1/TICKETS.md`](mobile-ui-critique-1/TICKETS.md): the first mobile design critique's 18 tickets,
  from issue [`108`](../issues/108-a-design-critique-scores-the-mobile-app-26-40.md).
- [`removed-source-view/TICKETS.md`](removed-source-view/TICKETS.md): the retained view in the track filter's 3 tickets,
  from issue [`109`](../issues/109-the-filter-cannot-show-the-tracks-a-removal-left-behind.md).
- [`mobile-ui-critique-2/TICKETS.md`](mobile-ui-critique-2/TICKETS.md): the second mobile design critique's 19 tickets,
  from issue [`123`](../issues/123-a-second-design-critique-scores-the-mobile-app-26-40.md).
- [`shared-client-modules/TICKETS.md`](shared-client-modules/TICKETS.md): the cross-client duplication review's 8
  tickets, from the architecture review of 3 November 2026.
- [`mobile-architecture-review/TICKETS.md`](mobile-architecture-review/TICKETS.md): the mobile architecture review's
  4 tickets, from the review of 8 November 2026.
- [`security-review-2026-11-09/TICKETS.md`](security-review-2026-11-09/TICKETS.md): the security review's 3 tickets,
  from 9 November 2026.
- [`mobile-e2e-clean-env/TICKETS.md`](mobile-e2e-clean-env/TICKETS.md): the committed mobile e2e environment's 7
  tickets, from the clean-env design of 16 November 2026.
- [`architecture-review-2026-11-28/TICKETS.md`](architecture-review-2026-11-28/TICKETS.md): the architecture review's
  5 tickets, from 28 November 2026.
- [`architecture-review-2026-11-28-access-and-cover/TICKETS.md`](architecture-review-2026-11-28-access-and-cover/TICKETS.md):
  the second architecture review's 2 tickets, from 28 November 2026.

## Conventions

- One file per ticket, named `NN-slug.md`. A top-level ticket is numbered in creation order; a feature set numbers from `01` in dependency order, blockers first; an audit or review set numbers by severity.
- The table above links every ticket reference to its file, so a reader lands on the ticket from any row.
- Each ticket declares `Status` and `Blocked by`. A ticket with no edges can start immediately; the frontier is every ticket whose blockers are `done`.
- Each ticket is a tracer bullet: it reaches a working end state on its own, however thin, rather than being a layer of a larger change.
- A ticket ends with its verification: the command or check that proves it is done. A `done` ticket records its outcome and a pointer instead.
- A ticket the product no longer needs is `done` with the `wontfix` label rather than deleted, so the decision it recorded stays readable.
- A ticket's `Status` is its row here. The `Labels` line records the roles it was triaged with, so a `done` ticket keeps them.
- Mark a ticket `done` by recording the outcome in the ticket, then updating its row here. Do not delete it.
- Do not add a progress status. The status rules are in [`../TRACKERS.md`](../TRACKERS.md).
