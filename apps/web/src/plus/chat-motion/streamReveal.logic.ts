const MIN_INTERVAL_MS = 400;
const MAX_INTERVAL_MS = 1_600;
const FIRST_INTERVAL_MS = 700;
const FINISH_MS = 900;
const PACING_MARGIN = 1.2;
const MIN_CHARS_PER_SEC = 120;

/** Characters across the soft fade tail behind the active reveal cursor. */
export const REVEAL_FADE_CHARS = 24;

export function maxRevealDescentPxPerSec(input: {
  readonly remainingHeight: number;
  readonly finished: boolean;
}): number {
  return input.finished
    ? Math.max(700, (input.remainingHeight / FINISH_MS) * 1_000)
    : Math.max(260, (input.remainingHeight / MAX_INTERVAL_MS) * 1_000);
}

/** Targets a character rate that bridges cleanly until the next streamed chunk arrives. */
export function resolveRevealSpeed(input: {
  readonly remainingChars: number;
  readonly intervalMs: number | null;
  readonly finished: boolean;
}): number {
  const durationMs = input.finished
    ? FINISH_MS
    : input.intervalMs === null
      ? FIRST_INTERVAL_MS
      : Math.min(MAX_INTERVAL_MS, Math.max(MIN_INTERVAL_MS, input.intervalMs * PACING_MARGIN));
  return Math.max(MIN_CHARS_PER_SEC, (input.remainingChars / durationMs) * 1_000);
}
