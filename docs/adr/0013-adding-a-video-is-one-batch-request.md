# Adding a video is one batch request

Adding a manually chosen video is one top-level request, `POST /tracks`, whose body carries the video URL and a non-empty list of at most one hundred playlist ids, and whose response carries one outcome per chosen playlist, in the order the ids were sent: `added`, `already_present`, or `refused`, where `refused` carries no reason.

The result is a list rather than one status code because a single code cannot say "four added, one already had it, one refused". `already_present` is a success, because it is the end state the user asked for. `refused` carries no reason because a playlist the account cannot see and a playlist it cannot write must be indistinguishable, so the batch cannot be used to learn which playlist ids exist.

The stubbed `POST /playlists/:id/tracks` is removed rather than kept beside the batch route. A path that already names a playlist cannot express a choice of several, and a path under the video cannot be built because the client does not have the video id until the server resolves the URL.
