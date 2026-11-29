/* The Pangolin Integration API contract, owned by shared so the context can
 * name it without reaching into the feature that implements it. */

export interface MintedResourceAccessToken {
  readonly id: string;
  readonly secret: string;
}

export interface MintResourceAccessTokenInput {
  readonly pangolinUserId: string;
  readonly validForSeconds: number;
  readonly title: string;
}

export interface OrgRole {
  readonly roleId: string | number;
  readonly name: string;
  readonly isAdmin: boolean;
}

/* The org user read: the roles the account holds, and the org-wide admin flag
 * the mapping deliberately does not use. */
export interface OrgUser {
  readonly roles: readonly OrgRole[];
  readonly isAdmin: boolean;
}

export interface ReadOrgUserInput {
  readonly pangolinUserId: string;
}

export interface IPangolinClient {
  mintResourceAccessToken(
    input: MintResourceAccessTokenInput
  ): Promise<MintedResourceAccessToken>;
  deleteResourceAccessToken(tokenId: string): Promise<void>;
  readOrgUser(input: ReadOrgUserInput): Promise<OrgUser>;
}
