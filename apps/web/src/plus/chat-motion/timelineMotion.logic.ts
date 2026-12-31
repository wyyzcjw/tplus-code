/** Returns visible row displacement, ignoring pure scroll without content movement. */
export function resolveVisibleRowDisplacement(input: {
  readonly contentDelta: number;
  readonly scrollDelta: number;
  readonly contentShrank: boolean;
}): number {
  if (Math.abs(input.contentDelta) < 0.5) {
    // Only animate unmoved rows when shrinking bottom content clamped scrollTop upward.
    return input.contentShrank && input.scrollDelta < -0.5 ? -input.scrollDelta : 0;
  }
  return input.contentDelta - input.scrollDelta;
}

/**
 * Resolves effective Web Animation progress in [0, 1], treating pending/delay phases
 * with `fill: "backwards"` as 0 rather than finished (1) so layout measurements stay exact.
 */
export function resolveAnimationProgress(input: {
  readonly playState: AnimationPlayState;
  readonly progress: number | null;
  readonly localTime: number | null;
  readonly delay: number;
}): number {
  if (input.playState === "finished" || input.playState === "idle") return 1;
  if (input.progress !== null) return input.progress;
  const local = input.localTime ?? 0;
  return local <= input.delay ? 0 : 1;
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
