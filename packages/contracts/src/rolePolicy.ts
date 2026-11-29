import { UserRole } from './enums.js';

/* The role decisions the server and both clients ask. A new action must name
 * its roles here, so a role rule cannot drift between surfaces. */
export enum RoleAction {
  CreatePlaylist = 'create_playlist',
  ManagePlaylist = 'manage_playlist',
  CurateTrack = 'curate_track',
  SyncPlaylist = 'sync_playlist',
  ManageEgress = 'manage_egress'
}

const ALLOWED_ROLES: Readonly<Record<RoleAction, readonly UserRole[]>> = {
  [RoleAction.CreatePlaylist]: [UserRole.Admin, UserRole.Member],
  [RoleAction.ManagePlaylist]: [UserRole.Admin, UserRole.Member],
  [RoleAction.CurateTrack]: [UserRole.Admin, UserRole.Member],
  [RoleAction.SyncPlaylist]: [UserRole.Admin, UserRole.Member, UserRole.Demo],
  [RoleAction.ManageEgress]: [UserRole.Admin]
};

export function roleAllows(role: UserRole, action: RoleAction): boolean {
  return ALLOWED_ROLES[action].includes(role);
}
