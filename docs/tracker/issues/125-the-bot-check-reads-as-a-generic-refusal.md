# 125: The bot check reads as a generic refusal

**State:** `triaged`
**Category:** `enhancement`
**Labels:** `enhancement`, `ready-for-agent`
**Blocked by:** None. Can start immediately.
**Tickets:** [`53`](../tasks/53-the-bot-check-reads-as-a-sign-in-challenge.md)

## Agent Brief

**Category:** enhancement
**Summary:** The phrase "Sign in to confirm you're not a bot" is stored as the generic `blocked` kind, beside HTTP 403 and 429. The egress page and the failed track row then say only that YouTube refused the exit or blocked the download, so the operator cannot see that the exit hit a sign-in challenge.

**Current behavior:**
`classifySourceFailure` maps the bot-check phrases, `HTTP Error 403` and `HTTP Error 429` to `blocked`. `failureMeaning` gives `blocked` one sentence. The egress page renders `egress.reason.blocked` and a failed track renders `trackRow.failure.blocked`. The raw yt-dlp text stays behind the row's details, but the leading sentence does not name the sign-in challenge and does not separate it from a rate limit.

**Desired behavior:**
The bot check is its own failure kind, `signIn`, carried by `SourceFailureKind` and `FailureKind`. The egress page says "YouTube asked this exit to sign in." and a failed track says "YouTube asked for a sign-in before this download." in English. The French catalogs say "YouTube a demandé une connexion depuis cette sortie." and "YouTube a demandé une connexion avant ce téléchargement." Generic 403 and 429 remain `blocked` with their current sentences. The wire protocol accepts and returns `signIn`, the server stores it, and both clients render it through the existing kind-driven sentence. The circuit-open message stays its own condition.

**Key interfaces:**

- `SourceFailureKind` in the YouTube package and `FailureKind` in the contracts package.
- `classifySourceFailure`, `failureMeaning`, and `failureOf`.
- `storedFailureKind` and the `failure_kind` column.
- The wire `reason` field on `/list` and the `failure` field in check facts.
- `egressReasonLabel` and `failureSentence` in the i18n package.

**Acceptance criteria:**

- [ ] `classifySourceFailure` returns `signIn` for "Sign in to confirm you're not a bot" and returns `blocked` for a plain `HTTP Error 403` or `HTTP Error 429`.
- [ ] `failureMeaning` gives `signIn` the exit-fault disposition and a sentence that names the sign-in challenge.
- [ ] `storedFailureKind` maps `signIn` to the contract's `signIn` kind, and the stored row carries it.
- [ ] The egress page renders the sign-in reason for `lastError = signIn` in English and French.
- [ ] A failed track row renders the sign-in sentence for `failureKind = signIn` in both clients and both languages.
- [ ] The socket round-trips `signIn` in a listing failure and in check facts.
- [ ] The generic `blocked` sentences are unchanged.

**Out of scope:**

- Adding cookie support or a new egress setting.
- Distinguishing every YouTube error string.
- Changing the circuit-open message.

## Observed

- The classifier folds the bot-check phrase, 403 and 429 into `blocked`.
- The egress page says "YouTube refused the exit." for every blocked check.
- A failed track says "YouTube blocked this download." for every blocked download.
- The operator cannot tell a sign-in challenge from a rate limit or a plain forbidden response without opening the raw reason.

## Expected

- The bot check is reported as a sign-in challenge.
- A plain 403 or 429 still reads as a generic refusal.
- Both the egress page and the track row use the same stored kind for the distinction.
- The raw yt-dlp text remains available behind the row's disclosure.

## Evidence

- `packages/youtube/src/errors/errors.ts`: `BLOCKED_PATTERNS` contains `/sign in to confirm/i`, `/confirm you.re not a bot/i`, `/http error 403/i` and `/http error 429/i`.
- The VPS returned `ERROR: [youtube] jNQXAC9IVRw: Sign in to confirm you’re not a bot. Use --cookies-from-browser or --cookies for the authentication.` through `01-FR-634`.
- `packages/i18n/src/en.ts`: `egress.reason.blocked` is "YouTube refused the exit." and `trackRow.failure.blocked` is "YouTube blocked this download."
- `packages/i18n/src/fr.ts` has the same generic sentences for those keys.
