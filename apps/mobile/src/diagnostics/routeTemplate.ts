/* The route template a report names: the router's segments, never a full URL
 * with parameters or a query. */
export function routeTemplate(segments: readonly string[]): string {
  return segments.length === 0 ? '/' : `/${segments.join('/')}`;
}
