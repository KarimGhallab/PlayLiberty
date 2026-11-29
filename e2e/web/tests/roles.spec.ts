import type { APIRequestContext } from '@playwright/test';

import { mutePlayback } from '../support/audio';
import {
  drainDownloads,
  playlistUrl,
  writeScenario
} from '../support/instance';
import {
  addPlaylist,
  openHeaderMenu,
  openPlaylist
} from '../support/playlists';
import { expect, test } from '../support/test';

/* The role journeys: one account per role through the dev edge's identity
 * headers. The partner seeds the demo's shared playlist; a demo cannot. */

const DEMO = {
  id: 'ci-demo',
  name: 'CI Demo',
  email: 'ci-demo@playliberty.test'
};
const MEMBER = {
  id: 'ci-partner',
  name: 'CI Partner',
  email: 'ci-partner@playliberty.test'
};
const SOURCE = 'E2Edemo001';
const TITLE = 'Demo Mix';
const STORED = { videoId: 'e2edemo001', title: 'Demo Song' };
const FAILED = { videoId: 'e2edemo002', title: 'Demo Broken' };

function identity(account: {
  readonly id: string;
  readonly name: string;
  readonly email: string;
}): Record<string, string> {
  return {
    'Remote-User': account.id,
    'Remote-User-Id': account.id,
    'Remote-Name': account.name,
    'Remote-Email': account.email
  };
}

function writeHeaders(account: {
  readonly id: string;
  readonly name: string;
  readonly email: string;
}): Record<string, string> {
  return { ...identity(account), 'X-PlayLiberty-Client': 'web' };
}

async function seedSharedPlaylist(request: APIRequestContext): Promise<{
  readonly playlistId: string;
}> {
  writeScenario({
    sources: {
      [SOURCE]: {
        title: TITLE,
        entries: [STORED, FAILED]
      }
    },
    downloads: { [FAILED.videoId]: 'fail' }
  });

  const partner = writeHeaders(MEMBER);
  const created = await request.post('/api/v1/playlists', {
    headers: partner,
    data: { url: playlistUrl(SOURCE) }
  });
  expect(created.status()).toBe(202);
  const playlistId: string = (await created.json()).playlistId;

  await expect
    .poll(
      async () => {
        const response = await request.get(
          `/api/v1/playlists/${playlistId}/tracks?limit=50`,
          { headers: writerHeaders(MEMBER) }
        );
        if (!response.ok()) {
          return 'unreadable';
        }

        const body = await response.json();
        return body.items.find(
          (item: { track: { title: string } }) =>
            item.track.title === FAILED.title
        )?.track.fileStatus;
      },
      { timeout: 30_000 }
    )
    .toBe('failed');

  const demoMe = await request.get('/api/v1/me', {
    headers: writerHeaders(DEMO)
  });
  expect(demoMe.ok()).toBe(true);
  const demoId: string = (await demoMe.json()).id;

  const shared = await request.post(`/api/v1/playlists/${playlistId}/shares`, {
    headers: partner,
    data: { accountId: demoId, level: 'write' }
  });
  expect(shared.ok()).toBe(true);

  const tracks = await request.get(
    `/api/v1/playlists/${playlistId}/tracks?limit=50`,
    { headers: writerHeaders(MEMBER) }
  );
  const items = (await tracks.json()).items;
  const stored = items.find(
    (item: { track: { title: string } }) => item.track.title === STORED.title
  );
  const failed = items.find(
    (item: { track: { title: string } }) => item.track.title === FAILED.title
  );

  if (stored === undefined || failed === undefined) {
    throw new Error('The shared playlist lost one of its tracks.');
  }

  return { playlistId };
}

function writerHeaders(account: {
  readonly id: string;
  readonly name: string;
  readonly email: string;
}): Record<string, string> {
  return { ...identity(account), 'X-PlayLiberty-Client': 'web' };
}

test('a demo plays, pins, copies and syncs with the writes locked', async ({
  browser,
  browserName,
  baseURL,
  request
}) => {
  test.setTimeout(120_000);
  const demo = writeHeaders(DEMO);
  const shared = await seedSharedPlaylist(request);
  const context = await browser.newContext({
    baseURL,
    extraHTTPHeaders: demo,
    // Only Chromium accepts clipboard-write; Firefox and WebKit allow the
    // click's gesture-backed write without it.
    permissions: browserName === 'chromium' ? ['clipboard-write'] : undefined
  });
  const demoPage = await context.newPage();
  await mutePlayback(demoPage);

  try {
    await demoPage.goto('/', { waitUntil: 'domcontentloaded' });
    await demoPage.getByRole('button', { name: 'Account' }).click();
    await expect(demoPage.getByText('Demo', { exact: true })).toBeVisible();
    await demoPage.keyboard.press('Escape');
    const addPlaylist = demoPage
      .getByRole('button', { name: 'Add a playlist', exact: true })
      .first();
    const createReason = demoPage.getByText(
      'Demo accounts cannot create playlists.'
    );
    await expect(addPlaylist).toBeDisabled();
    await expect(createReason).toBeHidden();
    await addPlaylist.hover();
    await expect(
      demoPage.getByRole('tooltip', {
        name: 'Demo accounts cannot create playlists.'
      })
    ).toBeVisible();

    await expect(demoPage.getByRole('link', { name: TITLE })).toBeVisible({
      timeout: 30_000
    });
    await drainDownloads(demoPage);
    await demoPage.reload({ waitUntil: 'domcontentloaded' });

    await demoPage
      .getByRole('button', { name: `Play ${TITLE}` })
      .first()
      .click();
    await expect(
      demoPage.getByRole('button', { name: `Pause ${TITLE}` }).first()
    ).toBeVisible();

    await demoPage
      .getByRole('button', { name: `More actions for ${TITLE}` })
      .click();
    await Promise.all([
      demoPage.waitForResponse(
        response =>
          new URL(response.url()).pathname.endsWith(
            `/playlists/${shared.playlistId}/pin`
          ) && response.status() === 200
      ),
      demoPage.getByRole('menuitem', { name: 'Pin', exact: true }).click()
    ]);
    await expect(
      demoPage
        .getByRole('region', { name: 'Pinned' })
        .getByRole('link', { name: TITLE })
    ).toBeVisible();

    await demoPage.getByRole('link', { name: TITLE }).first().click();
    const addTrack = demoPage.getByRole('button', {
      name: 'Add a track',
      exact: true
    });
    const trackReason = demoPage.getByText('Demo accounts cannot add tracks.');
    await expect(addTrack).toBeDisabled();
    await expect(trackReason).toBeHidden();
    await addTrack.hover();
    await expect(
      demoPage.getByRole('tooltip', {
        name: 'Demo accounts cannot add tracks.'
      })
    ).toBeVisible();

    const sync = demoPage.getByRole('button', { name: 'Sync the playlist' });
    await expect(sync).toBeEnabled();
    await Promise.all([
      demoPage.waitForResponse(
        response =>
          new URL(response.url()).pathname.endsWith(
            `/playlists/${shared.playlistId}/sync`
          ) && response.status() === 202
      ),
      sync.click()
    ]);

    await demoPage
      .getByRole('button', { name: `Actions for ${STORED.title}` })
      .click();
    await expect(
      demoPage.getByRole('menuitem', { name: 'Copy link' })
    ).toBeEnabled();
    await demoPage.getByRole('menuitem', { name: 'Copy link' }).click();
    await expect(demoPage.getByText('Link copied')).toBeVisible();

    await demoPage
      .getByRole('button', { name: `Actions for ${FAILED.title}` })
      .click();
    await expect(
      demoPage.getByRole('menuitem', { name: 'Retry' })
    ).toBeDisabled();
    await expect(
      demoPage.getByRole('menuitem', { name: 'Fetch whole' })
    ).toBeDisabled();
    await expect(
      demoPage.getByRole('menuitem', { name: 'Remove from playlist' })
    ).toBeDisabled();
    await expect(
      demoPage
        .getByRole('menu')
        .getByText('Demo accounts cannot remove, retry or fetch a whole video.')
    ).toBeVisible();
    await demoPage.keyboard.press('Escape');

    await openHeaderMenu(demoPage);
    await expect(
      demoPage.getByRole('menuitem', { name: 'Update the cover' })
    ).toBeDisabled();
    await expect(
      demoPage.getByRole('menuitem', { name: 'Sync now' })
    ).toBeEnabled();
    await demoPage.keyboard.press('Escape');
  } finally {
    await context.close();
  }
});

test('a member keeps the playlist and track actions', async ({
  browser,
  baseURL
}) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({
    baseURL,
    extraHTTPHeaders: writeHeaders(MEMBER)
  });
  const memberPage = await context.newPage();
  await mutePlayback(memberPage);

  try {
    await addPlaylist(memberPage, {
      sourceId: 'E2Emember01',
      title: 'Member Mix',
      entries: [{ videoId: 'e2emember01', title: 'Member Song' }]
    });
    await openPlaylist(memberPage, 'Member Mix');
    await expect(memberPage.getByText('Demo', { exact: true })).toHaveCount(0);
    await expect(
      memberPage.getByRole('button', { name: 'Add a track', exact: true })
    ).toBeEnabled();

    await openHeaderMenu(memberPage);
    for (const name of [
      'Share',
      'Rename',
      'Update the cover',
      'Sync now',
      'Delete'
    ]) {
      await expect(
        memberPage.getByRole('menuitem', { name, exact: true })
      ).toBeEnabled();
    }
    await memberPage.getByRole('menuitem', { name: 'Rename' }).click();
    const dialog = memberPage.getByRole('dialog');
    await dialog.getByLabel('Playlist name').fill('Member Mix Two');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(
      memberPage.getByRole('heading', { name: 'Member Mix Two' })
    ).toBeVisible();

    await memberPage
      .getByRole('button', { name: 'Actions for Member Song' })
      .click();
    await expect(
      memberPage.getByRole('menuitem', { name: 'Remove from playlist' })
    ).toBeEnabled();
    await memberPage
      .getByRole('menuitem', { name: 'Remove from playlist' })
      .click();
    await expect(memberPage.getByText('Removing track')).toBeVisible();
    await expect(memberPage.getByText('Member Song')).toHaveCount(0, {
      timeout: 15_000
    });

    await memberPage.getByRole('link', { name: 'Back to home' }).click();
    await expect(
      memberPage.getByRole('link', { name: 'VPN settings' })
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('an admin reaches the egress screen', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const door = page.getByRole('link', { name: 'VPN settings' });
  await expect(door).toBeVisible();
  await door.click();
  await expect(
    page.getByRole('heading', { name: 'VPN settings' })
  ).toBeVisible();
});
