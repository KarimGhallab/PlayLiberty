# The web stack

`apps/web` is a client-only single-page application: React 19.3 with the React Compiler enabled, built by Vite 8 (Rolldown) with TypeScript 6, routed by TanStack Router, server state in TanStack Query v5, the player and queue in a Zustand 5 store, styling SCSS with CSS Modules and BEM over CSS custom-property design tokens, dark only.

Playback is a single global HTML5 audio element with the Media Session API, and the queue and position persist in `sessionStorage`. A dedicated nginx container is the single public origin: it serves the built assets and reverse-proxies `/api` and `/healthz`, so the browser sees one origin and no CORS is needed.
