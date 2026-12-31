/** Returns visible row displacement, ignoring pure scroll without content movement. */
export function resolveVisibleRowDisplacement(input: {
  readonly contentDelta: number;
  readonly scrollDelta: number;
  readonly contentShrank: boolean;
}): number {
  if (Math.abs(input.contentDelta) < 0.5 && !input.contentShrank) return 0;
  return input.contentDelta - input.scrollDelta;
}

/**
 * Returns row IDs that newly arrived live. Initial history loading or thread switches
 * produce no arrivals except for a brand-new first user message.
 */
export function resolveLiveArrivedRowIds(
  knownIds: ReadonlySet<string>,
  ids: ReadonlyArray<string>,
  isFreshFirstSend: boolean,
): ReadonlyArray<string> {
  if (knownIds.size === 0) return isFreshFirstSend ? ids : [];
  const firstKnownIndex = ids.findIndex((id) => knownIds.has(id));
  if (firstKnownIndex === -1) return [];
  return ids.filter((id, index) => index > firstKnownIndex && !knownIds.has(id));
}
