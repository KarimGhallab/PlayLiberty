import {
  AssociationOrigin,
  FailureKind,
  PlaylistSyncStatus,
  Provider,
  TrackFileStatus,
  TrackSourceStatus,
  UserRole
} from '@playliberty/contracts';

import type {
  AccountRow,
  AssociationRow,
  PlaylistRow,
  TrackRow
} from '../../../platform/database/schema.js';

/* The clean instance the mobile journeys browse and play. Rows only: the
 * loader owns migrations, replay and media materialization. */
export interface CleanInstance {
  accounts: AccountRow[];
  playlists: PlaylistRow[];
  tracks: TrackRow[];
  associations: AssociationRow[];
}

const AT = '2026-11-16T09:00:00.000Z';

export const CLEAN_INSTANCE: CleanInstance = {
  accounts: [
    {
      id: 'f0000000-0000-4000-8000-000000000001',
      pangolinUserId: 'dev-user',
      displayName: 'Dev User',
      email: 'dev@playliberty.local',
      avatarUrl: null,
      role: UserRole.Admin,
      createdAt: AT,
      updatedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000000002',
      pangolinUserId: 'ci-partner',
      displayName: 'CI Partner',
      email: 'ci-partner@playliberty.test',
      avatarUrl: null,
      role: UserRole.Member,
      createdAt: AT,
      updatedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000000003',
      pangolinUserId: 'ci-demo',
      displayName: 'CI Demo',
      email: 'ci-demo@playliberty.test',
      avatarUrl: null,
      role: UserRole.Demo,
      createdAt: AT,
      updatedAt: AT
    }
  ],
  playlists: [
    {
      id: 'f0000000-0000-4000-8000-000000000101',
      ownerAccountId: 'f0000000-0000-4000-8000-000000000001',
      name: 'CI Jazz',
      provider: Provider.Youtube,
      sourcePlaylistId: 'CImobJazz01',
      sourceUrl: 'https://www.youtube.com/playlist?list=CImobJazz01',
      syncStatus: PlaylistSyncStatus.Idle,
      skipNonMusic: true,
      sort: null,
      lastSyncedAt: null,
      coverPath: null,
      coverUpdatedAt: null,
      trackCount: 5,
      createdAt: AT,
      updatedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000000102',
      ownerAccountId: 'f0000000-0000-4000-8000-000000000001',
      name: 'CI Rest',
      provider: Provider.Youtube,
      sourcePlaylistId: 'CImobRest01',
      sourceUrl: 'https://www.youtube.com/playlist?list=CImobRest01',
      syncStatus: PlaylistSyncStatus.Idle,
      skipNonMusic: true,
      sort: null,
      lastSyncedAt: null,
      coverPath: null,
      coverUpdatedAt: null,
      trackCount: 2,
      createdAt: AT,
      updatedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000000103',
      ownerAccountId: 'f0000000-0000-4000-8000-000000000001',
      name: 'CI Source',
      provider: Provider.Youtube,
      sourcePlaylistId: 'CImobAdd01',
      sourceUrl: 'https://www.youtube.com/playlist?list=CImobAdd01',
      syncStatus: PlaylistSyncStatus.Idle,
      skipNonMusic: true,
      sort: null,
      lastSyncedAt: null,
      coverPath: null,
      coverUpdatedAt: null,
      trackCount: 1,
      createdAt: AT,
      updatedAt: AT
    }
  ],
  tracks: [
    {
      id: 'f0000000-0000-4000-8000-000000000201',
      provider: Provider.Youtube,
      videoId: 'cimobjaz01',
      title: 'So What',
      durationSeconds: 545,
      skipNonMusic: true,
      thumbnailPath: 'thumbnails/ci/cimobjaz01.jpg',
      thumbnailUrl: 'https://i.ytimg.com/vi/cimobjaz01/hq.jpg',
      fileStatus: TrackFileStatus.Stored,
      sourceStatus: TrackSourceStatus.Available,
      filePath: 'media/ci/cimobjaz01.m4a',
      failureKind: null,
      failureReason: null,
      createdAt: AT,
      updatedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000000202',
      provider: Provider.Youtube,
      videoId: 'cimobjaz02',
      title: 'Kind Of Blue',
      durationSeconds: 420,
      skipNonMusic: true,
      thumbnailPath: 'thumbnails/ci/cimobjaz02.jpg',
      thumbnailUrl: 'https://i.ytimg.com/vi/cimobjaz02/hq.jpg',
      fileStatus: TrackFileStatus.Stored,
      sourceStatus: TrackSourceStatus.Available,
      filePath: 'media/ci/cimobjaz02.m4a',
      failureKind: null,
      failureReason: null,
      createdAt: AT,
      updatedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000000203',
      provider: Provider.Youtube,
      videoId: 'cimobjaz03',
      title: 'Blue In Green',
      durationSeconds: 337,
      skipNonMusic: true,
      thumbnailPath: 'thumbnails/ci/cimobjaz03.jpg',
      thumbnailUrl: 'https://i.ytimg.com/vi/cimobjaz03/hq.jpg',
      fileStatus: TrackFileStatus.Stored,
      sourceStatus: TrackSourceStatus.Available,
      filePath: 'media/ci/cimobjaz03.m4a',
      failureKind: null,
      failureReason: null,
      createdAt: AT,
      updatedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000000204',
      provider: Provider.Youtube,
      videoId: 'cimobjaz04',
      title: 'All Blues',
      durationSeconds: 690,
      skipNonMusic: true,
      thumbnailPath: 'thumbnails/ci/cimobjaz04.jpg',
      thumbnailUrl: 'https://i.ytimg.com/vi/cimobjaz04/hq.jpg',
      fileStatus: TrackFileStatus.Stored,
      sourceStatus: TrackSourceStatus.Available,
      filePath: 'media/ci/cimobjaz04.m4a',
      failureKind: null,
      failureReason: null,
      createdAt: AT,
      updatedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000000205',
      provider: Provider.Youtube,
      videoId: 'cimobjaz05',
      title: 'Blue Train',
      durationSeconds: 640,
      skipNonMusic: true,
      thumbnailPath: null,
      thumbnailUrl: 'https://i.ytimg.com/vi/cimobjaz05/hq.jpg',
      fileStatus: TrackFileStatus.Failed,
      sourceStatus: TrackSourceStatus.Available,
      filePath: null,
      failureKind: FailureKind.Unknown,
      failureReason: 'The E2E fake was told to fail this download.',
      createdAt: AT,
      updatedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000000206',
      provider: Provider.Youtube,
      videoId: 'cimobres01',
      title: 'Naima',
      durationSeconds: 290,
      skipNonMusic: true,
      thumbnailPath: 'thumbnails/ci/cimobres01.jpg',
      thumbnailUrl: 'https://i.ytimg.com/vi/cimobres01/hq.jpg',
      fileStatus: TrackFileStatus.Stored,
      sourceStatus: TrackSourceStatus.Available,
      filePath: 'media/ci/cimobres01.m4a',
      failureKind: null,
      failureReason: null,
      createdAt: AT,
      updatedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000000207',
      provider: Provider.Youtube,
      videoId: 'cimobres02',
      title: 'Equinox',
      durationSeconds: 400,
      skipNonMusic: true,
      thumbnailPath: 'thumbnails/ci/cimobres02.jpg',
      thumbnailUrl: 'https://i.ytimg.com/vi/cimobres02/hq.jpg',
      fileStatus: TrackFileStatus.Stored,
      sourceStatus: TrackSourceStatus.Available,
      filePath: 'media/ci/cimobres02.m4a',
      failureKind: null,
      failureReason: null,
      createdAt: AT,
      updatedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000000208',
      provider: Provider.Youtube,
      videoId: 'cimobadd01',
      title: 'Maiden Voyage',
      durationSeconds: 480,
      skipNonMusic: true,
      thumbnailPath: 'thumbnails/ci/cimobadd01.jpg',
      thumbnailUrl: 'https://i.ytimg.com/vi/cimobadd01/hq.jpg',
      fileStatus: TrackFileStatus.Stored,
      sourceStatus: TrackSourceStatus.Available,
      filePath: 'media/ci/cimobadd01.m4a',
      failureKind: null,
      failureReason: null,
      createdAt: AT,
      updatedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000000209',
      provider: Provider.Youtube,
      videoId: 'cimobvid01',
      title: 'Freddie Freeloader',
      durationSeconds: 590,
      skipNonMusic: true,
      thumbnailPath: 'thumbnails/ci/cimobvid01.jpg',
      thumbnailUrl: 'https://i.ytimg.com/vi/cimobvid01/hq.jpg',
      fileStatus: TrackFileStatus.Stored,
      sourceStatus: TrackSourceStatus.Available,
      filePath: 'media/ci/cimobvid01.m4a',
      failureKind: null,
      failureReason: null,
      createdAt: AT,
      updatedAt: AT
    }
  ],
  associations: [
    {
      id: 'f0000000-0000-4000-8000-000000001001',
      playlistId: 'f0000000-0000-4000-8000-000000000101',
      trackId: 'f0000000-0000-4000-8000-000000000201',
      origin: AssociationOrigin.Remote,
      position: 0,
      addedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000001002',
      playlistId: 'f0000000-0000-4000-8000-000000000101',
      trackId: 'f0000000-0000-4000-8000-000000000202',
      origin: AssociationOrigin.Remote,
      position: 1,
      addedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000001003',
      playlistId: 'f0000000-0000-4000-8000-000000000101',
      trackId: 'f0000000-0000-4000-8000-000000000203',
      origin: AssociationOrigin.Remote,
      position: 2,
      addedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000001004',
      playlistId: 'f0000000-0000-4000-8000-000000000101',
      trackId: 'f0000000-0000-4000-8000-000000000204',
      origin: AssociationOrigin.Remote,
      position: 3,
      addedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000001005',
      playlistId: 'f0000000-0000-4000-8000-000000000101',
      trackId: 'f0000000-0000-4000-8000-000000000205',
      origin: AssociationOrigin.Remote,
      position: 4,
      addedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000001006',
      playlistId: 'f0000000-0000-4000-8000-000000000102',
      trackId: 'f0000000-0000-4000-8000-000000000206',
      origin: AssociationOrigin.Remote,
      position: 0,
      addedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000001007',
      playlistId: 'f0000000-0000-4000-8000-000000000102',
      trackId: 'f0000000-0000-4000-8000-000000000207',
      origin: AssociationOrigin.Remote,
      position: 1,
      addedAt: AT
    },
    {
      id: 'f0000000-0000-4000-8000-000000001008',
      playlistId: 'f0000000-0000-4000-8000-000000000103',
      trackId: 'f0000000-0000-4000-8000-000000000208',
      origin: AssociationOrigin.Remote,
      position: 0,
      addedAt: AT
    }
  ]
};
