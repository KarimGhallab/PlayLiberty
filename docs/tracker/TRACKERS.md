# Tracker

Work tracking for the AI agent. Everything here is short-horizon and
actionable; it is not documentation and not a roadmap. Documentation lives in
the parent [`docs/`](../).

- [issues/](./issues/) - reviewed issues from critiques and audits, with a board
  index in [`issues/ISSUES_TRACKER.md`](./issues/ISSUES_TRACKER.md).
- [specs/](./specs/) - feature specs, from `/to-spec`.
- [tasks/](./tasks/) - actionable tickets with blocking edges, from `/to-tickets`.
  If generated from a spec, the tickets should be placed in a dedicated folder
  whose name is the ticket's name.

The `/ticket-lifecycle` skill owns the status and blocking rules. The tracker
binding is in [`issues/ISSUES_TRACKER.md`](./issues/ISSUES_TRACKER.md). The
labels are in [`../TRIAGE_LABEL.md`](../TRIAGE_LABEL.md).

## Vocabulary

Every ticket, issue, and spec carries one `Status`:

- `blocked`: at least one item in `Blocked by` is not `done`.
- `ready`: every item in `Blocked by` is `done`, or there are none.
- `done`: the work is complete and verified.

There is no `open`, `in-progress`, `triaged`, `superseded`, or `wontfix`
status. Labels carry triage and terminal reasons. A won't-fix item is `done`
with the `wontfix` label.

`Blocked by` names the tickets, issues, or specs that must be `done` before
this item can start.
