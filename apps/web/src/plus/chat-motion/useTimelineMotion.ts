import { useLayoutEffect, useRef } from "react";

import { useMediaQuery } from "../../hooks/useMediaQuery";
import { attachTimelineMotion, type TimelineMotionState } from "./timelineMotion";
import { resolveLiveArrivedRowIds } from "./timelineMotion.logic";

const TRAIL_MS = 1_200;
const FRESH_SEND_MS = 5_000;
const OPEN_SETTLE_MS = 400;

export function useTimelineMotion(input: {
  readonly enabled: boolean;
  readonly scroller: HTMLElement | null;
  readonly identity: string;
  readonly rows: ReadonlyArray<{ readonly id: string }>;
  readonly working: boolean;
  readonly suspended: boolean;
  readonly synced: boolean;
  readonly firstSendAt: string | null;
}) {
  const { enabled, scroller, identity, rows, working, suspended, synced, firstSendAt } = input;
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const trackerRef = useRef({
    identity: null as string | null,
    ids: new Set<string>() as ReadonlySet<string>,
    arrivals: new Map<string, number>(),
    animateUntil: 0,
    opening: false,
    calmUntil: 0,
    working: false,
    suspended: false,
  });
  const motionRef = useRef<ReturnType<typeof attachTimelineMotion> | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tracks newly arrived row IDs before the DOM MutationObserver fires for the same commit
  useLayoutEffect(() => {
    if (!enabled || reducedMotion) return;
    const state = trackerRef.current;
    const now = performance.now();
    const ids = rows.map((row) => row.id);
    if (state.identity !== identity) {
      state.identity = identity;
      state.ids = new Set();
      state.arrivals.clear();
      state.animateUntil = 0;
      state.working = false;
      state.opening = true;
      motionRef.current?.forget();
    }
    const isFreshFirstSend =
      firstSendAt !== null && Date.now() - Date.parse(firstSendAt) < FRESH_SEND_MS;
    if (isFreshFirstSend) {
      state.opening = false;
      state.calmUntil = 0;
    }
    if (state.opening) state.calmUntil = now + OPEN_SETTLE_MS;
    if (synced) state.opening = false;
    const settling = state.opening || now < state.calmUntil;
    const arrivals = settling ? [] : resolveLiveArrivedRowIds(state.ids, ids, isFreshFirstSend);
    for (const id of arrivals) state.arrivals.set(id, now);
    if (working || state.working || arrivals.length > 0) state.animateUntil = now + TRAIL_MS;
    state.ids = new Set(ids);
    state.working = working;
    state.suspended = suspended;
  }, [enabled, firstSendAt, identity, reducedMotion, rows, suspended, synced, working]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- attaches DOM mutation and highlight observers to animate streamed rows
  useLayoutEffect(() => {
    if (!enabled || !scroller || reducedMotion) return;
    const readState = (): TimelineMotionState => {
      const state = trackerRef.current;
      const now = performance.now();
      const settling = state.opening || now < state.calmUntil;
      return {
        animate: !settling && !state.suspended && (state.working || now < state.animateUntil),
        settling,
        ids: state.ids,
        arrivals: state.arrivals,
      };
    };
    const handle = attachTimelineMotion(scroller, readState);
    motionRef.current = handle;
    return () => {
      motionRef.current = null;
      handle.dispose();
    };
  }, [enabled, reducedMotion, scroller]);
}
