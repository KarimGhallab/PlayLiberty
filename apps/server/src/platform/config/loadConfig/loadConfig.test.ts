import { describe, expect, it } from 'vitest';

import { loadConfig } from './loadConfig.js';

const required = {
  MEDIA_ROOT: '/media',
  DATABASE_PATH: '/db.sqlite'
};

const pangolin = {
  PANGOLIN_API_URL: 'https://pangolin.example/v1',
  PANGOLIN_API_KEY: 'the-key',
  PANGOLIN_ORG_ID: '1'
};

describe('loadConfig', () => {
  it('parses overrides and the development role', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      ...required,
      DEV_USER_ROLE: 'demo',
      DOWNLOAD_CONCURRENCY: '3',
      PRUNE_CRON: '0 5 * * 1'
    });

    expect(config.devUserRole).toBe('demo');
    expect(config.download.concurrency).toBe(3);
  });

  it('reads the egress rotation overrides as numbers', () => {
    const overridden = loadConfig({
      NODE_ENV: 'test',
      ...required,
      EGRESS_FAILURE_LIMIT: '3',
      EGRESS_DRAIN_TIMEOUT_MS: '1000',
      EGRESS_SWITCH_COOLDOWN_MS: '0'
    });

    expect(overridden.egressFailureLimit).toBe(3);
    expect(overridden.egressDrainTimeoutMs).toBe(1000);
    expect(overridden.egressSwitchCooldownMs).toBe(0);
  });

  it('defaults the listing concurrency to two and accepts one to four', () => {
    const defaults = loadConfig({ NODE_ENV: 'test', ...required });
    expect(defaults.listingConcurrency).toBe(2);

    for (const value of ['1', '4']) {
      const config = loadConfig({
        NODE_ENV: 'test',
        ...required,
        LIST_CONCURRENCY: value
      });

      expect(config.listingConcurrency).toBe(Number(value));
    }

    for (const value of ['0', '5']) {
      expect(() =>
        loadConfig({
          NODE_ENV: 'test',
          ...required,
          LIST_CONCURRENCY: value
        })
      ).toThrow(/LIST_CONCURRENCY/);
    }
  });

  it('treats empty optional values as unset', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      ...required,
      PUBLIC_ORIGIN: ''
    });

    expect(config.publicOrigin).toBeNull();
  });

  it('defaults the mobile redirect allowlist in development only', () => {
    const development = loadConfig({
      NODE_ENV: 'development',
      ...required,
      EDGE_ASSERTION: 'dev-edge'
    });

    expect(development.mobileRedirectUris).toEqual([
      'dev.playliberty.app://provision',
      'exp+playliberty://provision'
    ]);

    const production = loadConfig({
      NODE_ENV: 'production',
      ...required,
      EDGE_ASSERTION: 'the-edge-secret',
      ...pangolin
    });

    expect(production.mobileRedirectUris).toEqual([]);

    const explicit = loadConfig({
      NODE_ENV: 'development',
      ...required,
      EDGE_ASSERTION: 'dev-edge',
      MOBILE_REDIRECT_URIS: 'https://playliberty.example/auth/callback'
    });

    expect(explicit.mobileRedirectUris).toEqual([
      'https://playliberty.example/auth/callback'
    ]);
  });

  it('fails when a required variable is missing', () => {
    expect(() => loadConfig({})).toThrow(/Invalid environment configuration/);
  });

  it('requires the edge assertion in every non-test runtime', () => {
    for (const nodeEnv of ['production', 'development', 'staging']) {
      expect(() => loadConfig({ NODE_ENV: nodeEnv, ...required })).toThrow(
        /EDGE_ASSERTION/
      );
    }

    const config = loadConfig({
      NODE_ENV: 'production',
      ...required,
      EDGE_ASSERTION: 'the-edge-secret',
      ...pangolin
    });

    expect(config.edgeAssertion).toBe('the-edge-secret');
  });

  it('classifies an unrecognised environment as production', () => {
    const config = loadConfig({
      NODE_ENV: 'staging',
      ...required,
      EDGE_ASSERTION: 'the-edge-secret',
      ...pangolin
    });

    expect(config.runtime).toBe('production');
  });

  it('exempts only the test runtime from the edge assertion', () => {
    const config = loadConfig({ NODE_ENV: 'test', ...required });

    expect(config.runtime).toBe('test');
    expect(config.edgeAssertion).toBeNull();
  });

  it('binds loopback by default', () => {
    const config = loadConfig({ NODE_ENV: 'test', ...required });

    expect(config.host).toBe('127.0.0.1');
  });

  it('accepts another loopback address', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      ...required,
      HOST: '::1'
    });

    expect(config.host).toBe('::1');
  });

  it('refuses a non-loopback bind without the opt-in', () => {
    expect(() =>
      loadConfig({
        NODE_ENV: 'development',
        ...required,
        EDGE_ASSERTION: 'the-edge-secret',
        HOST: '0.0.0.0'
      })
    ).toThrow(/ALLOW_NON_LOOPBACK_BIND/);
  });

  it('allows a non-loopback bind with the opt-in', () => {
    const config = loadConfig({
      NODE_ENV: 'development',
      ...required,
      EDGE_ASSERTION: 'the-edge-secret',
      HOST: '0.0.0.0',
      ALLOW_NON_LOOPBACK_BIND: 'true'
    });

    expect(config.host).toBe('0.0.0.0');
  });

  it('reads the Pangolin client and the mobile callbacks', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      ...required,
      PANGOLIN_API_URL: 'https://api.example.com/v1',
      PANGOLIN_API_KEY: 'the-key',
      PANGOLIN_ORG_ID: '7',
      PANGOLIN_RESOURCE_ID: '12',
      MOBILE_REDIRECT_URIS:
        'dev.playliberty.app://provision, https://example.com/auth/callback'
    });

    expect(config.pangolin).toEqual({
      apiUrl: 'https://api.example.com/v1',
      orgId: '7',
      apiKey: 'the-key',
      resourceId: 12
    });
    expect(config.mobileRedirectUris).toEqual([
      'dev.playliberty.app://provision',
      'https://example.com/auth/callback'
    ]);
  });

  it('reads the credential lifetimes and their defaults', () => {
    const defaults = loadConfig({ NODE_ENV: 'test', ...required });
    const overridden = loadConfig({
      NODE_ENV: 'test',
      ...required,
      MOBILE_ACCESS_TOKEN_LIFETIME_SECONDS: '3600',
      MOBILE_REFRESH_TOKEN_LIFETIME_SECONDS: '86400',
      MOBILE_FAMILY_LIFETIME_SECONDS: '172800'
    });

    expect(defaults.mobileAccessTokenLifetimeSeconds).toBe(12 * 60 * 60);
    expect(defaults.mobileRefreshTokenLifetimeSeconds).toBe(180 * 24 * 60 * 60);
    expect(defaults.mobileFamilyLifetimeSeconds).toBe(365 * 24 * 60 * 60);
    expect(overridden.mobileAccessTokenLifetimeSeconds).toBe(3600);
    expect(overridden.mobileRefreshTokenLifetimeSeconds).toBe(86400);
    expect(overridden.mobileFamilyLifetimeSeconds).toBe(172800);
  });

  it('refuses a credential that outlives its family', () => {
    expect(() =>
      loadConfig({
        NODE_ENV: 'test',
        ...required,
        MOBILE_ACCESS_TOKEN_LIFETIME_SECONDS: '7200',
        MOBILE_FAMILY_LIFETIME_SECONDS: '3600'
      })
    ).toThrow(/MOBILE_FAMILY_LIFETIME_SECONDS/);

    expect(() =>
      loadConfig({
        NODE_ENV: 'test',
        ...required,
        MOBILE_REFRESH_TOKEN_LIFETIME_SECONDS: '7200',
        MOBILE_FAMILY_LIFETIME_SECONDS: '3600'
      })
    ).toThrow(/MOBILE_FAMILY_LIFETIME_SECONDS/);
  });

  it('leaves provisioning unavailable when the Pangolin values are absent', () => {
    const config = loadConfig({ NODE_ENV: 'test', ...required });

    expect(config.pangolin).toBeNull();
    expect(config.mobileRedirectUris).toEqual([]);
  });

  it('refuses a partial Pangolin configuration', () => {
    expect(() =>
      loadConfig({
        NODE_ENV: 'test',
        ...required,
        PANGOLIN_API_URL: 'https://api.example.com/v1'
      })
    ).toThrow(/PANGOLIN_API_URL/);
  });

  it('enables mobile without the role source in development and test', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      ...required,
      PANGOLIN_RESOURCE_ID: '1'
    });

    expect(config.pangolin).toBeNull();
    expect(config.mobileResourceId).toBe(1);
  });

  it('requires the role source in production', () => {
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        ...required,
        EDGE_ASSERTION: 'the-edge-secret'
      })
    ).toThrow(/PANGOLIN_API_URL/);

    const config = loadConfig({
      NODE_ENV: 'production',
      ...required,
      EDGE_ASSERTION: 'the-edge-secret',
      ...pangolin
    });

    expect(config.pangolin).toEqual({
      apiUrl: 'https://pangolin.example/v1',
      orgId: '1',
      apiKey: 'the-key',
      resourceId: null
    });
  });
});
