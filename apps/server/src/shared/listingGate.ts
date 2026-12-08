/* The one seam every source listing passes through: a caller takes a slot and
 * runs its read inside the operation; the slot is released when it settles. */
export interface ListingGate {
  withListingSlot<Result>(operation: () => Promise<Result>): Promise<Result>;
}
