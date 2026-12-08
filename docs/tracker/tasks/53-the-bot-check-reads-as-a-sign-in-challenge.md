# 53: The bot check reads as a sign-in challenge

**Status:** done
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

The bot check is its own failure kind. `SourceFailureKind.SignIn` and `FailureKind.SignIn` carry it through the source, the wire, the stored `failure_kind`, and both clients.

`classifySourceFailure` matches "sign in to confirm" and "confirm you're not a bot" as `signIn`. `HTTP Error 403` and `HTTP Error 429` stay `blocked`. `failureMeaning` gives `signIn` the exit-fault disposition and the sentence "YouTube asked this exit to sign in." The generic blocked sentence is unchanged.

The egress page reads "YouTube asked this exit to sign in." and a failed track reads "YouTube asked for a sign-in before this download." in English. The French catalog says "YouTube a demandé une connexion depuis cette sortie." and "YouTube a demandé une connexion avant ce téléchargement." Both use the existing kind-driven sentence.

The agent wire table accepts and returns `signIn` on a listing failure and in check facts. `storedFailureKind` writes the contract's `signIn` into `failure_kind`. The circuit-open message is unchanged.

Tests cover the classifier split, the meaning, the stored kind, the wire table, the check facts, and both sentences.

See [the YouTube egress ADR](../../adr/0002-the-youtube-egress-runs-in-a-host-network-namespace.md).
