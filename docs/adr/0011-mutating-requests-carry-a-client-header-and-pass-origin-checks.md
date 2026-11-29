# Mutating requests carry a client header and pass origin checks

Every `POST`, `PUT`, `PATCH`, and `DELETE` must carry the `X-PlayLiberty-Client` header, and the server rejects any request without it. State is never mutated by `GET`.

On top of the required header, the server checks `Origin` and `Sec-Fetch-Site` and denies cross-site non-safe requests. A non-safelisted custom header cannot be set by a cross-site form, and a cross-origin script that tries to set it triggers a CORS preflight the origin never approves. `SameSite` on the edge cookie is defense in depth rather than the main control, and XSS defeats any CSRF defense, which is why the controls are layered.

`SameSite` alone was rejected as the main control because XSS defeats any CSRF defense. The rejected alternative does not cover the cases the header and origin checks cover.
