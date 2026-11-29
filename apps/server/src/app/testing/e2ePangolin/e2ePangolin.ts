import { readFileSync } from 'node:fs';

import { UserRole } from '@playliberty/contracts';

import type {
  IPangolinClient,
  OrgUser,
  ReadOrgUserInput
} from '../../../shared/pangolin.js';

import { LocalPangolinClient } from '../../../features/auth/pangolin/LocalPangolinClient.js';

/* The edge's Integration API, faked: the harness provisions through the local
 * issuer. E2E_PANGOLIN_ROLES overrides an identity's role. */
const DEFAULT_ROLES: Readonly<Record<string, UserRole>> = {
  'dev-user': UserRole.Admin,
  'ci-partner': UserRole.Member,
  'ci-demo': UserRole.Demo
};

export function createE2ePangolin(): IPangolinClient {
  const local = new LocalPangolinClient(UserRole.Admin);

  return {
    mintResourceAccessToken: () => local.mintResourceAccessToken(),
    deleteResourceAccessToken: () => local.deleteResourceAccessToken(),
    readOrgUser: async (input: ReadOrgUserInput): Promise<OrgUser> => {
      const role = roleFor(input.pangolinUserId);
      const isAdmin = role === UserRole.Admin;

      return {
        roles: [
          {
            roleId: input.pangolinUserId,
            name: nameOf(role),
            isAdmin
          }
        ],
        isAdmin
      };
    }
  };
}

/* Read per call, so the mobile harness can move one signed-in account between
 * roles without restarting the server. */
function roleFor(pangolinUserId: string): UserRole {
  const overrides = roleOverrides();

  return (
    overrides.get(pangolinUserId) ??
    DEFAULT_ROLES[pangolinUserId] ??
    UserRole.Member
  );
}

function roleOverrides(): Map<string, UserRole> {
  const path = process.env.E2E_PANGOLIN_ROLES;

  if (path === undefined || path.length === 0) {
    return new Map();
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(
      `The E2E_PANGOLIN_ROLES file at ${path} could not be read.`,
      { cause: error }
    );
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('The E2E_PANGOLIN_ROLES file must hold a role map.');
  }

  const roles = new Map<string, UserRole>();

  for (const [userId, value] of Object.entries(parsed)) {
    if (!isRole(value)) {
      throw new Error(
        `The E2E_PANGOLIN_ROLES file maps ${userId} to an unknown role.`
      );
    }

    roles.set(userId, value);
  }

  return roles;
}

function isRole(value: unknown): value is UserRole {
  return Object.values(UserRole).includes(value as UserRole);
}

function nameOf(role: UserRole): string {
  switch (role) {
    case UserRole.Admin:
      return 'Admin';
    case UserRole.Member:
      return 'Member';
    case UserRole.Demo:
      return 'Demo';
  }
}
