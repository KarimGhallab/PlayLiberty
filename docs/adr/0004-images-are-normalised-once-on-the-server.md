# Images are normalised once, on the server

Audio is served verbatim; images are the one kind of media the server re-encodes. A custom playlist cover must decode as JPEG, PNG or WebP, be at most 5 MB, and stay within the 64-megapixel decompression bound; `sharp` auto-orients it, crops the chosen square, caps its long edge at 1600px without enlarging, strips metadata, and writes WebP under `covers/`.

Every new upload is stored square: the browser sends the visible square as four fractions, and an upload without them uses the centered square. The uncropped original is not kept; covers stored before this rule keep the aspect they were stored with. The file is immutable and versioned: an upload writes the new file before the row commits, and the previous file is deleted only after the new row commits. The playlist row keeps the server-only path and the `coverUpdatedAt` version; the contract carries the version and never the path, so a replacement is a new URL and a new cache key. The cover media route resolves the playlist at the read need and serves the file with the private media cache.

The browser validates the type and size, previews the selection and sends the crop fractions, but the body stays the original bytes, because a direct API call can bypass every client check. This is an image pipeline beside the audio rule above, which still forbids audio transcoding.
