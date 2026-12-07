import { isIP } from 'node:net';

import { z } from 'zod';

import { UserRole } from '@playliberty/contracts';

import type { Config, Runtime } from '../types.js';

const optionalString = z.preprocess(
  value => (value === '' ? undefined : value),
  z.string().min(1).optional()
);

const optionalUrl = z.preprocess(
  value => (value === '' ? undefined : value),
  z.url().optional()
);

/* The credential policy: a short access token, a sliding refresh window, and a
 * family that ends a year after it was first issued. */
export const DEFAULT_ACCESS_TOKEN_LIFETIME_SECONDS = 12 * 60 * 60;
export const DEFAULT_REFRESH_TOKEN_LIFETIME_SECONDS = 180 * 24 * 60 * 60;
export const DEFAULT_FAMILY_LIFETIME_SECONDS = 365 * 24 * 60 * 60;

const LOOPBACK_HOSTS = new Set(['localhost', '::1', '0:0:0:0:0:0:0:1']);

/* The dev client returns the app scheme or the Expo dev-client scheme. With no
 * explicit allowlist, development accepts both; production never defaults. */
const DEVELOPMENT_MOBILE_REDIRECT_URIS = [
  'dev.playliberty.app://provision',
  'exp+playliberty://provision'
] as const;

function isLoopbackHost(host: string): boolean {
  return (
    LOOPBACK_HOSTS.has(host) || (isIP(host) === 4 && host.startsWith('127.'))
  );
}

/* An unrecognised environment is production, so a typo cannot relax a rule. */
function classifyRuntime(nodeEnv: string): Runtime {
  if (nodeEnv === 'test' || nodeEnv === 'development') {
    return nodeEnv;
  }

  return 'production';
}

const EnvSchema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  HOST: z.string().min(1).default('127.0.0.1'),
  ALLOW_NON_LOOPBACK_BIND: z
    .enum(['true', 'false'])
    .default('false')
    .transform(value => value === 'true'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  MEDIA_ROOT: z.string().min(1),
  DATABASE_PATH: z.string().min(1),
  PUBLIC_ORIGIN: optionalUrl,
  EDGE_ASSERTION: optionalString,
  /* The role source: URL, key and org id are one group, so a partial set is a
   * misconfiguration. Production requires it; the resource id is the switch. */
  PANGOLIN_API_URL: optionalUrl,
  PANGOLIN_API_KEY: optionalString,
  PANGOLIN_ORG_ID: optionalString,
  PANGOLIN_RESOURCE_ID: optionalString,
  /* The role a development process without Pangolin answers. */
  DEV_USER_ROLE: z.enum(UserRole).default(UserRole.Admin),
  /* The callbacks the provisioning route may redirect to, comma-separated. */
  MOBILE_REDIRECT_URIS: z.string().default(''),
  /* The credential lifetimes in seconds. Policy, not mechanism: a deployment
   * may tighten them without a code change. */
  MOBILE_ACCESS_TOKEN_LIFETIME_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(DEFAULT_ACCESS_TOKEN_LIFETIME_SECONDS),
  MOBILE_REFRESH_TOKEN_LIFETIME_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(DEFAULT_REFRESH_TOKEN_LIFETIME_SECONDS),
  MOBILE_FAMILY_LIFETIME_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(DEFAULT_FAMILY_LIFETIME_SECONDS),
  EGRESS_AGENT_SOCKET: z
    .string()
    .min(1)
    .default('/run/playliberty/egress-agent.sock'),
  EGRESS_FAILURE_LIMIT: z.coerce.number().int().min(1).max(20).default(5),
  EGRESS_DRAIN_TIMEOUT_MS: z.coerce.number().int().positive().default(60000),
  EGRESS_SWITCH_COOLDOWN_MS: z.coerce
    .number()
    .int()
    .nonnegative()
    .default(60000),
  LIST_CONCURRENCY: z.coerce.number().int().min(1).max(4).default(2),
  PRUNE_CRON: z.string().default('0 4 * * 0'),
  DOWNLOAD_CONCURRENCY: z.coerce.number().int().min(1).max(10).default(2),
  DOWNLOAD_SLEEP_REQUESTS: z.coerce.number().nonnegative().default(1),
  DOWNLOAD_SLEEP_INTERVAL_MIN: z.coerce.number().nonnegative().default(5),
  DOWNLOAD_SLEEP_INTERVAL_MAX: z.coerce.number().nonnegative().default(15),
  DOWNLOAD_LIMIT_RATE: z.string().default('5M'),
  DOWNLOAD_RETRIES: z.coerce.number().int().nonnegative().default(10),
  DOWNLOAD_FRAGMENT_RETRIES: z.coerce.number().int().nonnegative().default(10),
  DOWNLOAD_FILE_ACCESS_RETRIES: z.coerce
    .number()
    .int()
    .nonnegative()
    .default(3),
  DOWNLOAD_SOCKET_TIMEOUT: z.coerce.number().int().positive().default(30),
  DOWNLOAD_TIMEOUT_MS: z.coerce.number().int().positive().default(900000),
  YTDLP_BINARY: z.string().default('yt-dlp'),
  YOUTUBE_TRANSPORT: z.enum(['local', 'egress-agent']).default('local'),
  FFMPEG_BINARY: z.string().default('ffmpeg'),
  FFPROBE_BINARY: z.string().default('ffprobe'),
  E2E_HARNESS: z
    .enum(['true', 'false'])
    .default('false')
    .transform(value => value === 'true'),
  E2E_FAKE_SCRIPT: optionalString
});

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = EnvSchema.safeParse(env);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map(issue => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const value = parsed.data;
  const runtime = classifyRuntime(value.NODE_ENV);
  const edgeAssertion = value.EDGE_ASSERTION ?? null;
  const configuredRedirectUris = value.MOBILE_REDIRECT_URIS.split(',')
    .map(entry => entry.trim())
    .filter(entry => entry.length > 0);
  const mobileRedirectUris =
    runtime === 'development' && configuredRedirectUris.length === 0
      ? [...DEVELOPMENT_MOBILE_REDIRECT_URIS]
      : configuredRedirectUris;

  /* Without the assertion a directly reachable origin trusts whatever
   * `Remote-*` a caller sent; running open is a boot failure, not a choice. */
  if (runtime !== 'test' && edgeAssertion === null) {
    throw new Error(
      'Invalid environment configuration: EDGE_ASSERTION is required outside the test harness so the origin can tell the edge apart from a direct caller.'
    );
  }

  /* A bind beyond loopback is reachable from the network, so it takes a
   * deliberate opt-in. */
  if (!isLoopbackHost(value.HOST) && !value.ALLOW_NON_LOOPBACK_BIND) {
    throw new Error(
      `Invalid environment configuration: HOST ${value.HOST} is not loopback; use a loopback address or set ALLOW_NON_LOOPBACK_BIND=true.`
    );
  }

  const pangolinValues = [
    value.PANGOLIN_API_URL,
    value.PANGOLIN_API_KEY,
    value.PANGOLIN_ORG_ID
  ];
  const pangolinSet = pangolinValues.filter(entry => entry !== undefined);
  const resourceId =
    value.PANGOLIN_RESOURCE_ID === undefined
      ? null
      : Number(value.PANGOLIN_RESOURCE_ID);

  if (
    (pangolinSet.length > 0 && pangolinSet.length < pangolinValues.length) ||
    (resourceId !== null && (!Number.isInteger(resourceId) || resourceId <= 0))
  ) {
    throw new Error(
      'Invalid environment configuration: PANGOLIN_API_URL, PANGOLIN_API_KEY and PANGOLIN_ORG_ID must be set together, and the resource id must be a positive integer.'
    );
  }

  /* Production has no local reader, so the role source must be configured. */
  if (
    runtime !== 'test' &&
    runtime !== 'development' &&
    pangolinSet.length === 0
  ) {
    throw new Error(
      'Invalid environment configuration: PANGOLIN_API_URL, PANGOLIN_API_KEY and PANGOLIN_ORG_ID are required outside development and test.'
    );
  }

  /* A credential cannot outlive the family that owns it. */
  if (
    value.MOBILE_ACCESS_TOKEN_LIFETIME_SECONDS >
      value.MOBILE_FAMILY_LIFETIME_SECONDS ||
    value.MOBILE_REFRESH_TOKEN_LIFETIME_SECONDS >
      value.MOBILE_FAMILY_LIFETIME_SECONDS
  ) {
    throw new Error(
      'Invalid environment configuration: the mobile access and refresh lifetimes may not exceed MOBILE_FAMILY_LIFETIME_SECONDS.'
    );
  }

  return {
    runtime,
    port: value.PORT,
    host: value.HOST,
    logLevel: value.LOG_LEVEL,
    mediaRoot: value.MEDIA_ROOT,
    databasePath: value.DATABASE_PATH,
    publicOrigin: value.PUBLIC_ORIGIN ?? null,
    edgeAssertion,
    devUserRole: value.DEV_USER_ROLE,
    pangolin:
      value.PANGOLIN_API_URL !== undefined &&
      value.PANGOLIN_API_KEY !== undefined &&
      value.PANGOLIN_ORG_ID !== undefined
        ? {
            apiUrl: value.PANGOLIN_API_URL,
            orgId: value.PANGOLIN_ORG_ID,
            apiKey: value.PANGOLIN_API_KEY,
            resourceId
          }
        : null,
    mobileResourceId: resourceId,
    mobileRedirectUris,
    mobileAccessTokenLifetimeSeconds:
      value.MOBILE_ACCESS_TOKEN_LIFETIME_SECONDS,
    mobileRefreshTokenLifetimeSeconds:
      value.MOBILE_REFRESH_TOKEN_LIFETIME_SECONDS,
    mobileFamilyLifetimeSeconds: value.MOBILE_FAMILY_LIFETIME_SECONDS,
    egressAgentSocket: value.EGRESS_AGENT_SOCKET,
    egressFailureLimit: value.EGRESS_FAILURE_LIMIT,
    egressDrainTimeoutMs: value.EGRESS_DRAIN_TIMEOUT_MS,
    egressSwitchCooldownMs: value.EGRESS_SWITCH_COOLDOWN_MS,
    listingConcurrency: value.LIST_CONCURRENCY,
    pruneCron: value.PRUNE_CRON,
    ytdlpBinary: value.YTDLP_BINARY,
    youtubeTransport: value.YOUTUBE_TRANSPORT,
    ffmpegBinary: value.FFMPEG_BINARY,
    ffprobeBinary: value.FFPROBE_BINARY,
    downloadTimeoutMs: value.DOWNLOAD_TIMEOUT_MS,
    download: {
      concurrency: value.DOWNLOAD_CONCURRENCY,
      sleepRequests: value.DOWNLOAD_SLEEP_REQUESTS,
      sleepIntervalMin: value.DOWNLOAD_SLEEP_INTERVAL_MIN,
      sleepIntervalMax: value.DOWNLOAD_SLEEP_INTERVAL_MAX,
      limitRate: value.DOWNLOAD_LIMIT_RATE,
      retries: value.DOWNLOAD_RETRIES,
      fragmentRetries: value.DOWNLOAD_FRAGMENT_RETRIES,
      fileAccessRetries: value.DOWNLOAD_FILE_ACCESS_RETRIES,
      socketTimeout: value.DOWNLOAD_SOCKET_TIMEOUT
    },
    e2eHarness: value.E2E_HARNESS,
    e2eFakeScript: value.E2E_FAKE_SCRIPT ?? null
  };
}
