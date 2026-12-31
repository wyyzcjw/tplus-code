export const ACTIVITY_MIN_DURATION_MS = 1_000;
/** Brief thinking gaps between tools would only flicker if shown right away. */
export const THINKING_DELAY_MS = 1_000;

const PENDING_KEY = "__plus_activity_pending__";

export interface ActivitySlot<T> {
  readonly key: string;
  readonly content: T | null;
}

export interface DisplayedActivity<T> extends ActivitySlot<T> {
  readonly threadKey: string;
  /** Group scope; when it changes, the previous tool already moved into history above. */
  readonly scope: string;
  readonly thinking: boolean;
  readonly since: number;
  readonly until: number;
  readonly previous: ActivitySlot<T> | null;
}

export interface IncomingActivity<T> extends ActivitySlot<T> {
  readonly threadKey: string;
  readonly scope: string;
  readonly thinking: boolean;
  readonly isTurnStart: boolean;
  readonly deadlinePassed: boolean;
}

/**
 * Keeps each live activity label visible for at least `ACTIVITY_MIN_DURATION_MS`, then advances
 * to the latest label. A tool that already moved into another scope yields immediately because
 * it remains readable in the history above.
 */
export function advanceSmoothedActivity<T>(
  displayed: DisplayedActivity<T> | null,
  incoming: IncomingActivity<T>,
  now: () => number,
): DisplayedActivity<T> {
  const { threadKey, scope, key, content, thinking, isTurnStart, deadlinePassed } = incoming;

  const show = (previous: ActivitySlot<T> | null): DisplayedActivity<T> => {
    const timestamp = now();
    return {
      threadKey,
      scope,
      key,
      content,
      thinking,
      since: timestamp,
      until: timestamp + ACTIVITY_MIN_DURATION_MS,
      previous,
    };
  };

  const holdBlank = (previous: ActivitySlot<T> | null): DisplayedActivity<T> => {
    const timestamp = now();
    return {
      threadKey,
      scope,
      key: PENDING_KEY,
      content: null,
      thinking: true,
      since: timestamp,
      until: timestamp + THINKING_DELAY_MS,
      previous,
    };
  };

  if (displayed === null || displayed.threadKey !== threadKey) {
    return thinking && !isTurnStart ? holdBlank(null) : show(null);
  }

  const outgoing: ActivitySlot<T> = { key: displayed.key, content: displayed.content };

  if (displayed.key === key && (thinking || displayed.scope === scope)) {
    const previous = deadlinePassed ? null : displayed.previous;
    return displayed.content === content &&
      displayed.previous === previous &&
      displayed.scope === scope
      ? displayed
      : { ...displayed, scope, content, previous };
  }

  if (displayed.key === PENDING_KEY) {
    return thinking && !deadlinePassed ? displayed : show(outgoing);
  }

  if (!displayed.thinking && displayed.scope !== scope) {
    return thinking ? holdBlank(outgoing) : show(outgoing);
  }

  const minEnd = displayed.since + ACTIVITY_MIN_DURATION_MS;
  const waitingForThinking = displayed.until > minEnd;
  if (thinking && !displayed.thinking && !waitingForThinking) {
    return { ...displayed, until: Math.max(minEnd, now()) + THINKING_DELAY_MS };
  }
  if (!thinking && waitingForThinking) {
    return { ...displayed, until: minEnd };
  }
  return deadlinePassed ? show(outgoing) : displayed;
}
