# The server stack

One Node 26 process built with Fastify 5 and compiled by `tsc`, owning a local SQLite database through `better-sqlite3` and Drizzle ORM, with `drizzle-kit` migrations committed and applied at startup.

The process depends on `packages/contracts`, the Zod schemas that define the `/api/v1` REST surface, and `packages/youtube`, the only module allowed to invoke yt-dlp. Streaming authorizes the request and delegates byte ranges to `@fastify/static`. Downloads and the weekly prune run in the same process, using the `track` rows as the queue; one process means SQLite is sufficient and no job claiming between workers is needed.
