import type { AppContext } from '../context.js';
import { createEntry } from './entry/entry.js';
import type { Access } from './entry/entry.js';
import { createPangolinRoleSource } from './roleSource/pangolinRoleSource.js';

/* One access object per feature registration. The Role source is the only
 * adapter the seam knows. */
export function createAccess(context: AppContext): Access {
  return createEntry({
    database: context.database,
    roleSource: createPangolinRoleSource(context)
  });
}
