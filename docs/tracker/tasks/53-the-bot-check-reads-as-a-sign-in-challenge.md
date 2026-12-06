# 53: The bot check reads as a sign-in challenge

**Status:** ready-for-agent
**Labels:** `enhancement`, `ready-for-agent`
**Source:** [The bot check reads as a generic refusal](../issues/125-the-bot-check-reads-as-a-generic-refusal.md)
**Blocked by:** None. Can start immediately.

## Observed

`classifySourceFailure` folds the bot-check phrases, `HTTP Error 403` and `HTTP Error 429` into `blocked`. `failureMeaning` gives `blocked` one sentence. The egress page renders `egress.reason.blocked` ("YouTube refused the exit.") and a failed track renders `trackRow.failure.blocked` ("YouTube blocked this download.").

The raw yt-dlp text is available behind the row's details, but the leading sentence does not name the sign-in challenge or separate it from a rate limit. On `01-FR-634`, the tool returned "Sign in to confirm you're not a bot. Use --cookies-from-browser or --cookies for the authentication."

## Expected

The bot check is its own failure kind, `signIn`, carried by `SourceFailureKind` and `FailureKind`. The Egress page says "YouTube asked this exit to sign in." and a failed track says "YouTube asked for a sign-in before this download." in English. The French catalogs say "YouTube a demandé une connexion depuis cette sortie." and "YouTube a demandé une connexion avant ce téléchargement."

A generic 403 or 429 remains `blocked` with the current sentences. The socket accepts and returns `signIn` on a listing failure and in check facts. The server stores it in `failure_kind`, and both clients render it through the existing kind-driven sentence. The circuit-open message stays its own condition because no exit was asked.

## Evidence

- `packages/youtube/src/errors/errors.ts`, `BLOCKED_PATTERNS` contains `/sign in to confirm/i`, `/confirm you.re not a bot/i`, `/http error 403/i` and `/http error 429/i`.
- The VPS returned `ERROR: [youtube] jNQXAC9IVRw: Sign in to confirm you’re not a bot. Use --cookies-from-browser or --cookies for the authentication.` through `01-FR-634`.
- `packages/i18n/src/en.ts`: `egress.reason.blocked` is "YouTube refused the exit." and `trackRow.failure.blocked` is "YouTube blocked this download."
- `packages/i18n/src/fr.ts` carries the same generic sentences for those keys.

## Acceptance criteria

- [ ] `classifySourceFailure` returns `signIn` for "Sign in to confirm you're not a bot" and returns `blocked` for a plain `HTTP Error 403` or `HTTP Error 429`.
- [ ] `failureMeaning` gives `signIn` the exit-fault disposition and a sentence that names the sign-in challenge.
- [ ] `storedFailureKind` maps `signIn` to the contract's `signIn` kind, and the stored row carries it.
- [ ] The Egress page renders the sign-in reason for `lastError = signIn` in English and French.
- [ ] A failed track row renders the sign-in sentence for `failureKind = signIn` on both clients and in both languages.
- [ ] The socket round-trips `signIn` in a listing failure and in check facts.
- [ ] The generic `blocked` sentences are unchanged.

## Verification

```sh
pnpm --filter @playliberty/youtube test
pnpm --filter @playliberty/i18n test
pnpm --filter @playliberty/server exec vitest run src/features/tracks/trackLifecycle/trackLifecycle.test.ts
pnpm run build
pnpm run lint:check
```
