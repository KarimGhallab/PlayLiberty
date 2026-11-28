import { randomUUID } from 'node:crypto';

import { UserRole } from '@playliberty/contracts';

import type {
  IPangolinClient,
  MintedResourceAccessToken,
  OrgUser
} from '../../../shared/pangolin.js';

/* The local issuer: a development process or the harness mints process-local
 * UUIDs without the edge API. The role is the chosen identity, not the request. */
export class LocalPangolinClient implements IPangolinClient {
  constructor(private readonly _role: UserRole) {}

  public async mintResourceAccessToken(): Promise<MintedResourceAccessToken> {
    return { id: randomUUID(), secret: randomUUID() };
  }

  public async deleteResourceAccessToken(): Promise<void> {
    return Promise.resolve();
  }

  public async readOrgUser(): Promise<OrgUser> {
    const isAdmin = this._role === UserRole.Admin;

    return {
      roles: [
        {
          roleId: 'local',
          name:
            this._role === UserRole.Admin
              ? 'Admin'
              : this._role === UserRole.Member
                ? 'Member'
                : 'Demo',
          isAdmin
        }
      ],
      isAdmin
    };
  }
}
