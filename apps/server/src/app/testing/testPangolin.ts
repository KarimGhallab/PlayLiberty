import { randomUUID } from 'node:crypto';

import { UserRole } from '@playliberty/contracts';

import type {
  IPangolinClient,
  MintedResourceAccessToken,
  OrgRole,
  OrgUser,
  ReadOrgUserInput
} from '../../shared/pangolin.js';

function roleName(role: UserRole): string {
  if (role === UserRole.Admin) {
    return 'Admin';
  }

  return role === UserRole.Member ? 'Member' : 'Demo';
}

/* The test harness's role source: a seeded user id maps to a role, and an
 * unknown id is a member, the ordinary account. */
export class TestPangolinClient implements IPangolinClient {
  private readonly _orgUsers = new Map<string, OrgUser>();
  private _failing = false;

  constructor(
    private readonly _roles: Readonly<Record<string, UserRole>> = {}
  ) {}

  withRoles(pangolinUserId: string, roles: readonly OrgRole[]): this {
    this._orgUsers.set(pangolinUserId, { roles, isAdmin: false });
    return this;
  }

  failRoleRead(): this {
    this._failing = true;
    return this;
  }

  async mintResourceAccessToken(): Promise<MintedResourceAccessToken> {
    return { id: randomUUID(), secret: randomUUID() };
  }

  async deleteResourceAccessToken(): Promise<void> {
    return Promise.resolve();
  }

  async readOrgUser(input: ReadOrgUserInput): Promise<OrgUser> {
    if (this._failing) {
      throw new Error('Pangolin is down');
    }

    const explicit = this._orgUsers.get(input.pangolinUserId);

    if (explicit !== undefined) {
      return explicit;
    }

    const role = this._roles[input.pangolinUserId] ?? UserRole.Member;
    const isAdmin = role === UserRole.Admin;

    return {
      roles: [{ roleId: input.pangolinUserId, name: roleName(role), isAdmin }],
      isAdmin
    };
  }
}
