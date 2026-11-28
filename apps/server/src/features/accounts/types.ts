/* An account as the instance holds it; the pipeline only reads the edge's
 * identity. The role is not here: authorization reads it from Pangolin. */
export interface AuthAccount {
  id: string;
  pangolinUserId: string;
  displayName: string;
  email: string | null;
  avatarUrl: string | null;
}

/* What the edge forwards, not an account: there may be no row yet, and the name
 * is whatever the provider sent, including null. */
export interface ForwardedIdentity {
  pangolinUserId: string;
  name: string | null;
  email: string | null;
}
