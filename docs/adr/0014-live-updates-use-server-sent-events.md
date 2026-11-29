# Live updates use Server-Sent Events

The web client keeps its screens current with one long-lived `GET /api/v1/events` that answers `text/event-stream`. The server pushes an event when server state changes: a sync run starts or settles, a track moves through the download states, a playlist is renamed or deleted, a track is added, removed or retried, a share is granted or revoked. An event is an invalidation hint and never data: it names what changed, and the client refetches the reads it already owns through TanStack Query. A heartbeat keeps the connection open, the client re-reads every query when the stream opens or reopens, and there is no polling interval anywhere.

The transport is Server-Sent Events rather than a WebSocket because the need is one-way: `EventSource` reconnects on its own, the request is a `GET` so the client header does not apply, and no second protocol has to be built, secured and tested.

A WebSocket was rejected because it would add a second protocol for a one-way need. The client owns the reconnect from a backoff timer rather than leaving it to `EventSource`, so a session the edge keeps refusing stops retrying instead of being retried on the browser's fixed schedule. The browser's fixed reconnect schedule was rejected for the same reason.
