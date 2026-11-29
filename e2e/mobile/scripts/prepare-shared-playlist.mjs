import { readFile, writeFile } from 'node:fs/promises';

/* The demo cannot create a playlist, so the harness seeds one the partner owns
 * and shares write. The signed-in dev-user is moved to demo by the role file. */

const webUrl = process.env.E2E_WEB_URL;
const scenarioPath = process.env.E2E_SCENARIO;

if (webUrl === undefined || scenarioPath === undefined) {
  throw new Error('E2E_WEB_URL and E2E_SCENARIO are required.');
}

const SOURCE_ID = 'E2Edemo001';
const PLAYLIST_URL = `https://www.youtube.com/playlist?list=${SOURCE_ID}`;
const PLAYLIST_TITLE = 'Demo Mix';
const STORED = { videoId: 'e2edemo001', title: 'Demo Song' };
const FAILED = { videoId: 'e2edemo002', title: 'Demo Broken' };

const scenario = JSON.parse(await readFile(scenarioPath, 'utf8'));

scenario.sources[SOURCE_ID] = {
  title: PLAYLIST_TITLE,
  entries: [STORED, FAILED]
};
scenario.downloads = { ...scenario.downloads, [FAILED.videoId]: 'fail' };
await writeFile(scenarioPath, JSON.stringify(scenario, null, 2), 'utf8');

function headers(user, name, email) {
  return {
    'Remote-User': user,
    'Remote-User-Id': user,
    'Remote-Name': name,
    'Remote-Email': email,
    'X-PlayLiberty-Client': 'web',
    'Content-Type': 'application/json'
  };
}

const partner = headers(
  'ci-partner',
  'CI Partner',
  'ci-partner@playliberty.test'
);
const demo = headers('dev-user', 'Dev User', 'dev@playliberty.local');

async function request(path, init) {
  return fetch(`${webUrl}/api/v1${path}`, init);
}

const created = await request('/playlists', {
  method: 'POST',
  headers: partner,
  body: JSON.stringify({ url: PLAYLIST_URL })
});

if (created.status !== 202) {
  throw new Error(
    `Creating the shared playlist answered ${created.status}, not 202.`
  );
}

const playlistId = (await created.json()).playlistId;

async function tracks() {
  const response = await request(`/playlists/${playlistId}/tracks?limit=50`, {
    headers: partner
  });

  if (!response.ok) {
    throw new Error(`Reading the shared tracks answered ${response.status}.`);
  }

  return response.json();
}

let ready = false;

for (let attempt = 0; attempt < 120; attempt += 1) {
  const page = await tracks();
  const stored = page.items.find(item => item.track.title === STORED.title);
  const failed = page.items.find(item => item.track.title === FAILED.title);

  if (
    stored?.track.fileStatus === 'stored' &&
    failed?.track.fileStatus === 'failed'
  ) {
    ready = true;
    break;
  }

  await new Promise(resolve => setTimeout(resolve, 500));
}

if (!ready) {
  throw new Error('The shared playlist did not settle its two tracks.');
}

const me = await request('/me', { headers: demo });

if (!me.ok) {
  throw new Error(`Reading the demo account answered ${me.status}.`);
}

const demoId = (await me.json()).id;
const shared = await request(`/playlists/${playlistId}/shares`, {
  method: 'POST',
  headers: partner,
  body: JSON.stringify({ accountId: demoId, level: 'write' })
});

if (!shared.ok) {
  throw new Error(`Sharing the playlist answered ${shared.status}.`);
}

process.stdout.write(`Shared "${PLAYLIST_TITLE}" with the demo.\n`);
