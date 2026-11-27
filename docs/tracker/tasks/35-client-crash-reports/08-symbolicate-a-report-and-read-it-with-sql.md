# 08: Symbolicate a report and read it with SQL

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** [`01`](01-accept-a-client-report.md) and [`07`](07-keep-the-release-artifacts.md).

## What to build

The diagnostics runbook and the release runbook rows that make a stored report actionable. The diagnostics runbook carries the grouped query and the detail query. The grouped query groups by app version, kind and fingerprint and returns the count, the first and last seen, the newest report id and the route. The detail query selects one report by id and prints the stack, the breadcrumbs, the request ids and the player context.

The runbook carries the three symbolication commands: the Hermes map with `metro-symbolicate` for a JavaScript stack, the R8 mapping with `retrace` for a Java or Kotlin stack, and the unstripped libraries with `ndk-stack` for a native stack. The release runbook names the artifacts and the commands. Spec 32's release checklist gains the artifact row.

The verification seeds a few reports in a test database, runs both queries, and symbolicates one sample stack of each kind with the artifacts from ticket 07.

## Acceptance criteria

- [ ] The grouped query returns the count, first and last seen, newest report id and route for seeded reports.
- [ ] The detail query returns the stack, breadcrumbs, request ids and player context for one report.
- [ ] A JavaScript stack symbolicates to a source file and line with the Hermes map.
- [ ] A Java stack symbolicates to a class and method with the R8 mapping.
- [ ] A native address symbolicates to a function with the unstripped library.
- [ ] The release runbook names the artifacts and the three commands.
- [ ] Spec 32's release checklist names the artifacts.

## Verification

Run `sqlite3` against a seeded database for the two queries. Run the three symbolication commands on sample stacks from a release build. The commands and the expected output are in the diagnostics runbook.
