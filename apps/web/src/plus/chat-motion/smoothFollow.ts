const CATCHUP_SECONDS = 0.16;
const RESIZE_STABILIZE_MS = 150;
const STALE_BOTTOM_RETRY_BAND_PX = 200;

export interface SpringScrollState {
  readonly position: number;
  readonly velocity: number;
}

/** Critically damped spring step so continuous target updates keep momentum without overshoot. */
export function stepCriticallyDampedScroll(
  state: SpringScrollState,
  target: number,
  dtSeconds: number,
  duration = CATCHUP_SECONDS,
): SpringScrollState {
  const omega = 2 / duration;
  const delta = state.position - target;
  const impulse = state.velocity + omega * delta;
  const decay = Math.exp(-omega * dtSeconds);
  return {
    position: target + (delta + impulse * dtSeconds) * decay,
    velocity: (state.velocity - omega * impulse * dtSeconds) * decay,
  };
}

/**
 * LegendList's scroll-end retry can issue an instant scrollTo a slightly stale bottom offset
 * while new streamed lines are still arriving. Keep gliding to the live bottom instead of
 * snapping backward.
 */
export function isStaleBottomFollowRetry(input: {
  readonly goal: number;
  readonly maxScrollTop: number;
  readonly currentScrollTop: number;
  readonly activeTarget: number;
  readonly stickyEnd: boolean;
  readonly active: boolean;
  readonly resizing: boolean;
}): boolean {
  if (!input.stickyEnd || !input.active || input.resizing) return false;
  return (
    input.goal >= Math.min(input.activeTarget, input.currentScrollTop) - 2 &&
    input.maxScrollTop - input.goal <= STALE_BOTTOM_RETRY_BAND_PX
  );
}

export function attachSmoothFollow(
  scroller: HTMLElement,
  reveal: { readonly isActive: () => boolean },
) {
  let frameId = 0;
  let target = 0;
  let stickyEnd = false;
  let lastWrittenTop = 0;
  let lastFrameAt = 0;
  let lastSizeKey = "";
  let resizedAt = Number.NEGATIVE_INFINITY;
  let motion: SpringScrollState = { position: 0, velocity: 0 };

  const maxScrollTop = () => Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  const stop = () => {
    cancelAnimationFrame(frameId);
    frameId = 0;
    stickyEnd = false;
  };

  const readSizeKey = () => `${scroller.clientWidth}x${scroller.clientHeight}`;
  const isResizing = () => {
    const current = readSizeKey();
    if (lastSizeKey !== "" && lastSizeKey !== current) resizedAt = performance.now();
    lastSizeKey = current;
    return performance.now() - resizedAt < RESIZE_STABILIZE_MS;
  };

  const step = (now: number) => {
    const externalShift = scroller.scrollTop - lastWrittenTop;
    if (Math.abs(externalShift) > 1) {
      motion = { ...motion, position: motion.position + externalShift };
    }
    const max = maxScrollTop();
    const goal = stickyEnd ? max : Math.min(target, max);
    const dt = Math.min(0.05, Math.max(0, now - lastFrameAt) / 1_000);
    lastFrameAt = now;
    motion = stepCriticallyDampedScroll(motion, goal, dt);
    const settled = Math.abs(goal - motion.position) < 0.3 && Math.abs(motion.velocity) < 4;
    scroller.scrollTop = settled ? goal : motion.position;
    lastWrittenTop = scroller.scrollTop;
    isResizing();
    if (settled) {
      frameId = 0;
      stickyEnd = false;
    } else {
      frameId = requestAnimationFrame(step);
    }
  };

  const aim = (goal: number, toBottom: boolean) => {
    target = toBottom && frameId !== 0 ? Math.max(target, goal) : goal;
    stickyEnd = toBottom;
    if (frameId !== 0) return;
    lastWrittenTop = scroller.scrollTop;
    motion = { position: lastWrittenTop, velocity: 0 };
    lastFrameAt = performance.now();
    frameId = requestAnimationFrame(step);
  };

  const nativeScrollTo = scroller.scrollTo;

  scroller.scrollTo = (options?: ScrollToOptions | number, y?: number) => {
    const goal = typeof options === "object" ? options.top : undefined;
    const max = maxScrollTop();
    const resizing = isResizing();
    const toBottom = goal !== undefined && goal >= max - 2;
    const staleRetry =
      goal !== undefined &&
      isStaleBottomFollowRetry({
        goal,
        maxScrollTop: max,
        currentScrollTop: scroller.scrollTop,
        activeTarget: target,
        stickyEnd,
        active: frameId !== 0,
        resizing,
      });
    const continuous =
      (toBottom && !resizing && (frameId !== 0 || reveal.isActive())) || staleRetry;
    if (
      typeof options !== "object" ||
      goal === undefined ||
      (options.behavior !== "smooth" && !continuous)
    ) {
      stop();
      Reflect.apply(
        nativeScrollTo,
        scroller,
        typeof options === "number" ? [options, y] : [options],
      );
      return;
    }
    aim(staleRetry ? max : goal, toBottom || staleRetry);
  };

  const gestures = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
  for (const gesture of gestures) scroller.addEventListener(gesture, stop, { passive: true });

  return {
    isActive: () => frameId !== 0,
    stop,
    dispose: () => {
      stop();
      Reflect.deleteProperty(scroller, "scrollTo");
      for (const gesture of gestures) scroller.removeEventListener(gesture, stop);
    },
  };
}
