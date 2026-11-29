import { z } from 'zod';

import type {
  IPangolinClient,
  MintResourceAccessTokenInput,
  MintedResourceAccessToken,
  OrgUser,
  ReadOrgUserInput
} from '../../../../shared/pangolin.js';

import type { PangolinConfig } from '../../../../platform/config/types.js';

/* Server calls to Pangolin: mint a per-user access token for the app's resource
 * and delete it when a family ends; the API key stays server-side. */

export class PangolinError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PangolinError';
  }
}

const TOKEN_RESPONSE_SCHEMA = z.object({
  success: z.boolean(),
  data: z
    .object({
      accessTokenId: z.string().min(1),
      accessToken: z.string().min(1)
    })
    .nullable(),
  message: z.string().optional()
});

const DELETE_RESPONSE_SCHEMA = z.object({
  success: z.boolean(),
  message: z.string().optional()
});

const ORG_ROLE_SCHEMA = z.object({
  roleId: z.union([z.string(), z.number()]),
  name: z.string().min(1),
  isAdmin: z.boolean()
});

const ORG_USER_RESPONSE_SCHEMA = z.object({
  success: z.boolean().optional(),
  data: z.object({
    isAdmin: z.boolean().optional(),
    roles: z.array(ORG_ROLE_SCHEMA)
  }),
  message: z.string().optional()
});

const REQUEST_TIMEOUT_MS = 10_000;
/* The role read gates every guarded action, so a slow answer is a failed
 * answer. */
const ROLE_REQUEST_TIMEOUT_MS = 3_000;

export class PangolinClient implements IPangolinClient {
  constructor(
    private readonly _config: PangolinConfig,
    private readonly _fetch: typeof fetch = fetch
  ) {}

  async mintResourceAccessToken(
    input: MintResourceAccessTokenInput
  ): Promise<MintedResourceAccessToken> {
    const resourceId = this._config.resourceId;

    if (resourceId === null) {
      throw new PangolinError('No Pangolin resource is configured for mobile');
    }

    const url = `${this._config.apiUrl.replace(/\/+$/, '')}/public-resource/${resourceId}/access-token`;

    const response = await this._fetch(url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this._config.apiKey}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        validForSeconds: input.validForSeconds,
        title: input.title,
        userId: input.pangolinUserId
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });

    const body: unknown = await response.json().catch(() => null);
    const parsed = TOKEN_RESPONSE_SCHEMA.safeParse(body);

    if (!response.ok || !parsed.success || !parsed.data.success) {
      const message = parsed.success
        ? parsed.data.message
        : `Pangolin answered ${response.status}`;

      throw new PangolinError(message ?? 'Pangolin refused the token request');
    }

    const token = parsed.data.data;

    if (token === null) {
      throw new PangolinError('Pangolin answered without a token');
    }

    return { id: token.accessTokenId, secret: token.accessToken };
  }

  async deleteResourceAccessToken(tokenId: string): Promise<void> {
    const url = `${this._config.apiUrl.replace(/\/+$/, '')}/access-token/${encodeURIComponent(tokenId)}`;
    const response = await this._fetch(url, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${this._config.apiKey}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });

    /* A token already gone is the state the delete wants. */
    if (response.status === 404) {
      return;
    }

    const body: unknown = await response.json().catch(() => null);
    const parsed = DELETE_RESPONSE_SCHEMA.safeParse(body);

    if (!response.ok || (parsed.success && !parsed.data.success)) {
      const message = parsed.success
        ? parsed.data.message
        : `Pangolin answered ${response.status}`;

      throw new PangolinError(message ?? 'Pangolin refused the token deletion');
    }
  }

  async readOrgUser(input: ReadOrgUserInput): Promise<OrgUser> {
    const url = `${this._config.apiUrl.replace(/\/+$/, '')}/org/${encodeURIComponent(this._config.orgId)}/user/${encodeURIComponent(input.pangolinUserId)}`;
    const response = await this._fetch(url, {
      method: 'GET',
      headers: { authorization: `Bearer ${this._config.apiKey}` },
      signal: AbortSignal.timeout(ROLE_REQUEST_TIMEOUT_MS)
    });

    const body: unknown = await response.json().catch(() => null);
    const parsed = ORG_USER_RESPONSE_SCHEMA.safeParse(body);

    if (!response.ok) {
      const message =
        typeof body === 'object' &&
        body !== null &&
        'message' in body &&
        typeof body.message === 'string'
          ? body.message
          : `Pangolin answered ${response.status}`;

      throw new PangolinError(message);
    }

    if (!parsed.success || parsed.data.success === false) {
      throw new PangolinError(
        parsed.success
          ? (parsed.data.message ?? 'Pangolin refused the role read')
          : 'Pangolin refused the role read: invalid body'
      );
    }

    return {
      roles: parsed.data.data.roles,
      isAdmin: parsed.data.data.isAdmin ?? false
    };
  }
}
