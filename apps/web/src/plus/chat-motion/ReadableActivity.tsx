import {
  advanceSmoothedActivity,
  type DisplayedActivity,
} from "@t3tools/client-runtime/plus/activitySmoothing";
import { useLayoutEffect, useState, type ReactNode } from "react";

import { useDeadlinePassed } from "../../hooks/useDeadline";

/** Beyond this window the replaced row has already settled into history above. */
const HANDOFF_WINDOW_MS = 100;
const TURN_START_WINDOW_MS = 1_500;

let lastHandedOff: {
  readonly state: DisplayedActivity<ReactNode>;
  readonly capturedAt: number;
} | null = null;

function resumePrevious(): DisplayedActivity<ReactNode> | null {
  return lastHandedOff && Date.now() - lastHandedOff.capturedAt < HANDOFF_WINDOW_MS
    ? lastHandedOff.state
    : null;
}

export function ReadableActivity({
  enabled,
  threadKey,
  scope,
  activityKey,
  thinking = false,
  turnStartedAt = null,
  children,
}: {
  readonly enabled: boolean;
  readonly threadKey: string;
  readonly scope: string;
  readonly activityKey: string;
  readonly thinking?: boolean;
  readonly turnStartedAt?: string | null;
  readonly children: ReactNode;
}) {
  if (!enabled) return children;
  return (
    <ReadableActivityInner
      threadKey={threadKey}
      scope={scope}
      activityKey={activityKey}
      thinking={thinking}
      turnStartedAt={turnStartedAt}
    >
      {children}
    </ReadableActivityInner>
  );
}

function ReadableActivityInner({
  threadKey,
  scope,
  activityKey,
  thinking,
  turnStartedAt,
  children,
}: {
  readonly threadKey: string;
  readonly scope: string;
  readonly activityKey: string;
  readonly thinking: boolean;
  readonly turnStartedAt: string | null;
  readonly children: ReactNode;
}) {
  const incoming = { threadKey, scope, key: activityKey, content: children, thinking };
  const [state, setState] = useState<DisplayedActivity<ReactNode>>(() => {
    const isTurnStart =
      turnStartedAt !== null && Date.now() - Date.parse(turnStartedAt) < TURN_START_WINDOW_MS;
    const prev = resumePrevious();
    const deadlinePassed = prev !== null && Date.now() >= prev.until;
    const next = advanceSmoothedActivity(
      prev,
      { ...incoming, isTurnStart, deadlinePassed },
      Date.now,
    );
    return { ...next, previous: null };
  });
  const deadlinePassed = useDeadlinePassed(state.until);
  const displayed = advanceSmoothedActivity(
    state,
    { ...incoming, isTurnStart: false, deadlinePassed },
    Date.now,
  );
  if (displayed !== state) setState(displayed);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands the shown label over to the replacement row across remounts
  useLayoutEffect(() => {
    lastHandedOff = { state: displayed, capturedAt: Date.now() };
    return () => {
      lastHandedOff = { state: displayed, capturedAt: Date.now() };
    };
  }, [displayed]);

  const { previous } = displayed;
  return (
    <div
      data-plus-motion="tool"
      data-plus-motion-content={displayed.key}
      className="relative min-h-7 w-full min-w-0 overflow-clip"
    >
      {previous ? (
        <div
          key={`exit:${previous.key}`}
          aria-hidden="true"
          data-plus-activity-motion="exit"
          className="absolute inset-x-0 top-0 motion-reduce:hidden"
        >
          {previous.content}
        </div>
      ) : null}
      <div key={displayed.key} data-plus-activity-motion={previous ? "enter" : undefined}>
        {displayed.content}
      </div>
    </div>
  );
}
