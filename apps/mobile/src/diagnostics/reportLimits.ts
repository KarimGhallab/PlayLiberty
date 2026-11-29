/* One report is capped on the phone before it is stored or sent; the server's
 * body limit is larger so the cap is the client's promise, not the transport's. */
export const MAX_REPORT_BYTES = 256 * 1024;
export const MAX_BREADCRUMBS = 50;
export const MAX_REQUEST_IDS = 5;
export const MAX_PENDING_REPORTS = 100;
export const MAX_PENDING_BYTES = 10 * 1024 * 1024;
