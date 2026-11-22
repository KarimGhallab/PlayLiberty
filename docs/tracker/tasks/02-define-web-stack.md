# Define the web client stack

**Status:** resolved
**Labels:** `enhancement`

## Outcome

The stack is recorded in [`The web stack`](../../adr/0007-the-web-stack.md): React 19 with the React Compiler, Vite 8, TypeScript 6, TanStack Router and Query, Zustand 5, SCSS with CSS Modules over the token stylesheet, one global audio element with the Media Session API, `sessionStorage` persistence, and Vitest with RTL, jsdom and MSW. The client is served by a dedicated nginx container as the single public origin; the CSRF defense is [`Mutating requests carry a client header and pass origin checks`](../../adr/0011-mutating-requests-carry-a-client-header-and-pass-origin-checks.md). The skeleton landed in [`05-scaffold-web`](05-scaffold-web.md).

See [the web stack](../../adr/0007-the-web-stack.md).
