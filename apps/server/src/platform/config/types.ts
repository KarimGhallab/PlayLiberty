import type { UserRole } from '@playliberty/contracts';
import type { DownloadOptions } from '@playliberty/youtube';

/* Which process reads a source: the server's own yt-dlp, or the egress agent
 * inside the tunnel. The default keeps a workstation and the tests local. */
export type YoutubeListTransport = 'local' | 'egress-agent';

/* The Integration API: the base including `/v1`, the org whose user roles are
 * read, and the API key. The resource id is set only when mobile is served. */
export interface PangolinConfig {
  apiUrl: string;
  orgId: string;
  apiKey: string;
  resourceId: number | null;
}

/* The only three shapes a process runs in. Anything unrecognised is treated as
 * production, so an unknown NODE_ENV cannot relax a boot rule. */
export type Runtime = 'test' | 'development' | 'production';

export interface Config {
  runtime: Runtime;
  port: number;
  host: string;
  logLevel: string;
  mediaRoot: string;
  databasePath: string;
  publicOrigin: string | null;
  /* The secret the edge injects, required so a request at the port directly
   * cannot forge the identity headers. Required outside the test harness. */
  edgeAssertion: string | null;
  /* The role the local development reader answers, so a workstation can try
   * each role without Pangolin. */
  devUserRole: UserRole;
  /* The Pangolin Integration API, or null when the runtime uses the local
   * reader (development) or no reader is configured (test). */
  pangolin: PangolinConfig | null;
  /* The mobile resource id, independent of the role source: development can
   * enable mobile with the local issuer and no Pangolin configuration. */
  mobileResourceId: number | null;
  /* The exact callbacks provisioning may redirect to. */
  mobileRedirectUris: string[];
  /* The mobile credential lifetimes, in seconds: the access token, the sliding
   * refresh window, and the family's absolute cap. */
  mobileAccessTokenLifetimeSeconds: number;
  mobileRefreshTokenLifetimeSeconds: number;
  mobileFamilyLifetimeSeconds: number;
  /* The egress agent's socket: the host owns it, the pod only connects. */
  egressAgentSocket: string;
  /* The rotation policy: failures before a switch, the drain bound, and the
   * cooldown that keeps a burst of parallel failures from walking the pool. */
  egressFailureLimit: number;
  egressDrainTimeoutMs: number;
  egressSwitchCooldownMs: number;
  /* How many source listings may run at once, taken through the listing gate. */
  listingConcurrency: number;
  pruneCron: string;
  ytdlpBinary: string;
  youtubeTransport: YoutubeListTransport;
  ffmpegBinary: string;
  ffprobeBinary: string;
  downloadTimeoutMs: number;
  download: DownloadOptions;
  /* The explicit test-harness opt-in. The E2E routes and the fake adapter are
   * unreachable without it, even under the test runtime. */
  e2eHarness: boolean;
  /* The E2E fake adapter's scenario file, read only under the test harness.
   * The fake is not even imported otherwise. */
  e2eFakeScript: string | null;
}
