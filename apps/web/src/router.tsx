import type { QueryClient } from '@tanstack/react-query';
import {
  Outlet,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  notFound
} from '@tanstack/react-router';

import { currentAccountQuery } from '@playliberty/api-client';
import { RoleAction, roleAllows } from '@playliberty/contracts';

import { queryClient } from './shared/api/queryClient';
import { useEventStream } from './shared/api/useEventStream/useEventStream';
import NotFoundPage from './shared/components/NotFoundPage/NotFoundPage';
import PlayerAudio from './shared/player/PlayerAudio/PlayerAudio';
import PlayerBar from './shared/player/PlayerBar/PlayerBar';
import { useDocumentTitle } from './shared/useDocumentTitle/useDocumentTitle';

import EgressPage from './views/egress/EgressPage/EgressPage';
import LibraryPage from './views/library/LibraryPage/LibraryPage';
import PlaylistDetailPage from './views/playlist-detail/PlaylistDetailPage/PlaylistDetailPage';
import TrackPage from './views/track/TrackPage/TrackPage';

/*
 * The bar and the audio element are siblings of the outlet, not children of a
 * route, so playback survives navigation. Exported for the shell test.
 */
export function AppShell() {
  /* One connection for the tab, held across navigation rather than reopened. */
  useEventStream();
  /* Derived from the route and the player, so one writer owns it above both. */
  useDocumentTitle();

  return (
    <>
      <Outlet />
      <PlayerBar />
      <PlayerAudio />
    </>
  );
}

interface RouterContext {
  queryClient: QueryClient;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: AppShell
});

const libraryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: LibraryPage
});

const playlistDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/playlists/$playlistId',
  validateSearch: (search: Record<string, unknown>): { track?: string } => ({
    track:
      typeof search.track === 'string' && search.track.length > 0
        ? search.track
        : undefined
  }),
  component: PlaylistDetailPage
});

const trackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tracks/$trackId',
  component: TrackPage
});

const egressRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/egress',
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient
      .query(currentAccountQuery)
      .catch(() => null);

    if (me !== null && !roleAllows(me.role, RoleAction.ManageEgress)) {
      throw notFound();
    }
  },
  component: EgressPage,
  notFoundComponent: NotFoundPage
});

const notFoundRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '$',
  component: NotFoundPage
});

export const routeTree = rootRoute.addChildren([
  libraryRoute,
  playlistDetailRoute,
  trackRoute,
  egressRoute,
  notFoundRoute
]);

export const router = createRouter({
  routeTree,
  context: { queryClient }
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
