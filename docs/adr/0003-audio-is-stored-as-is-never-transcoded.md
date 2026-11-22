# Audio is stored as-is, never transcoded

Downloads prefer the AAC stream, stored in an M4A container at about 128 kbps and seekable from the first byte, and it is served verbatim as `Content-Type: audio/mp4`. The server runs no encoder and keeps no transcode cache, so the stored stream is effectively the playback contract.

A video with no AAC stream is stored as the Opus stream YouTube does offer rather than refused, because the alternative to a playable file in the wrong container is no file at all. The caveat is that Safari and some mobile players cannot be relied on to play Opus.

Refusing a video without AAC was rejected. The rejected alternative loses because it leaves no playable file, while the Opus fallback leaves a file that some players can still play.
