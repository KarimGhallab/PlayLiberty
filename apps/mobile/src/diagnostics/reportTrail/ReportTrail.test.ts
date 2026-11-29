import { describe, expect, it } from '@jest/globals';

import { ClientBreadcrumbKind } from '@playliberty/contracts';

import { ReportTrail } from './ReportTrail';

describe('ReportTrail', () => {
  it('records a route change and a failed request with its status and request id', () => {
    const trail = new ReportTrail();

    trail.setRoute('/playlists/[playlistId]');
    trail.recordApiFailure({
      method: 'GET',
      path: '/api/v1/playlists/p1/tracks',
      status: 503,
      requestId: 'request-9'
    });

    expect(trail.route()).toBe('/playlists/[playlistId]');
    expect(trail.breadcrumbs()).toEqual([
      expect.objectContaining({
        kind: ClientBreadcrumbKind.Route,
        label: '/playlists/[playlistId]'
      }),
      expect.objectContaining({
        kind: ClientBreadcrumbKind.ApiFailure,
        label: 'GET /api/v1/playlists/p1/tracks',
        status: 503,
        requestId: 'request-9'
      })
    ]);
    expect(trail.requestIds()).toEqual([
      { requestId: 'request-9', status: 503 }
    ]);
  });

  it('keeps the last five request ids', () => {
    const trail = new ReportTrail();

    for (let index = 0; index < 6; index += 1) {
      trail.recordApiFailure({
        method: 'GET',
        path: `/api/v1/playlists/${index}`,
        status: 500,
        requestId: `request-${index}`
      });
    }

    expect(trail.requestIds()).toEqual([
      { requestId: 'request-1', status: 500 },
      { requestId: 'request-2', status: 500 },
      { requestId: 'request-3', status: 500 },
      { requestId: 'request-4', status: 500 },
      { requestId: 'request-5', status: 500 }
    ]);
  });

  it('does not record a request id when the response carried none', () => {
    const trail = new ReportTrail();

    trail.recordApiFailure({
      method: 'POST',
      path: '/api/v1/playlists',
      status: 500,
      requestId: null
    });

    expect(trail.breadcrumbs()).toHaveLength(1);
    expect(trail.requestIds()).toEqual([]);
  });
});
