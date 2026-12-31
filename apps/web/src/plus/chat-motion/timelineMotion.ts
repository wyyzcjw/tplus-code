import { attachSmoothFollow } from "./smoothFollow";
import { createStreamReveal } from "./streamReveal";
import { resolveAnimationProgress, resolveVisibleRowDisplacement } from "./timelineMotion.logic";

const EASE_OUT_QUINT = "cubic-bezier(0.22, 1, 0.36, 1)";
const SLIDE_DURATION_MS = 260;
const ENTER_DURATION_MS = 220;
const EXIT_DURATION_MS = 100;
const MOUNT_GRACE_MS = 1_000;
const COLLAPSE_RECENTER_MS = 300;

interface MeasuredRow {
  readonly element: HTMLElement;
  readonly movable: HTMLElement;
  readonly top: number;
  readonly height: number;
  readonly left: number;
  readonly width: number;
  readonly contentKey: string | undefined;
}

export interface TimelineMotionState {
  readonly animate: boolean;
  readonly settling?: boolean;
  readonly ids: ReadonlySet<string>;
  readonly arrivals: ReadonlyMap<string, number>;
}

const activeSlides = new WeakMap<HTMLElement, { animation: Animation; from: number }>();
const activeFades = new WeakMap<HTMLElement, { animation: Animation; from: number }>();

function animationProgress(animation: Animation): number {
  const timing = animation.effect?.getComputedTiming();
  return resolveAnimationProgress({
    playState: animation.playState,
    progress: timing?.progress ?? null,
    localTime: typeof timing?.localTime === "number" ? timing.localTime : null,
    delay: typeof timing?.delay === "number" ? timing.delay : 0,
  });
}

function currentSlideOffset(element: HTMLElement): number {
  const slide = activeSlides.get(element);
  return slide ? slide.from * (1 - animationProgress(slide.animation)) : 0;
}

function currentOpacity(element: HTMLElement): number {
  const fade = activeFades.get(element);
  return fade ? fade.from + (1 - fade.from) * animationProgress(fade.animation) : 1;
}

interface MotionTiming {
  readonly duration: number;
  readonly easing: string;
  readonly delay?: number;
}

function slideElement(
  element: HTMLElement,
  from: number,
  timing: MotionTiming = { duration: SLIDE_DURATION_MS, easing: EASE_OUT_QUINT },
) {
  activeSlides.get(element)?.animation.cancel();
  activeSlides.delete(element);
  if (Math.abs(from) < 0.5) return;
  const animation = element.animate(
    [{ transform: `translateY(${from}px)` }, { transform: "none" }],
    { id: "tplus-row-slide", fill: "backwards", ...timing },
  );
  const record = { animation, from };
  activeSlides.set(element, record);
  const clear = () => {
    if (activeSlides.get(element) === record) activeSlides.delete(element);
  };
  animation.finished.then(clear, clear);
  return animation;
}

function fadeInElement(element: HTMLElement, delay: number, from = 0) {
  activeFades.get(element)?.animation.cancel();
  activeFades.delete(element);
  if (from > 0.98) return;
  const animation = element.animate([{ opacity: from }, { opacity: 1 }], {
    id: "tplus-row-enter",
    duration: ENTER_DURATION_MS,
    delay,
    easing: "ease-out",
    fill: "backwards",
  });
  const record = { animation, from };
  activeFades.set(element, record);
  const clear = () => {
    if (activeFades.get(element) === record) activeFades.delete(element);
  };
  animation.finished.then(clear, clear);
}

function hasStreamingAssistantGrowth(
  before: ReadonlyMap<string, MeasuredRow>,
  after: ReadonlyMap<string, MeasuredRow>,
): boolean {
  for (const [key, row] of after) {
    if (key.includes("\0")) continue;
    const prev = before.get(key);
    if (!prev || row.height <= prev.height + 0.5) continue;
    if (
      row.element.dataset.messageRole === "assistant" &&
      row.element.querySelector(".chat-markdown[data-streaming], .chat-markdown[data-plus-reveal]")
    ) {
      return true;
    }
  }
  return false;
}

function enterElement(element: HTMLElement, delay: number) {
  fadeInElement(element, delay);
  slideElement(element, 6, { duration: ENTER_DURATION_MS, delay, easing: EASE_OUT_QUINT });
}

export function attachTimelineMotion(scroller: HTMLElement, readState: () => TimelineMotionState) {
  let measured = new Map<string, MeasuredRow>();
  let lastScrollTop = scroller.scrollTop;
  let lastScrollHeight = scroller.scrollHeight;
  let lastCollapseAt = Number.NEGATIVE_INFINITY;
  let deferredMeasureTimer: ReturnType<typeof setTimeout> | undefined;
  let stale = false;

  const measure = () => {
    const next = new Map<string, MeasuredRow>();
    const viewport = scroller.getBoundingClientRect();
    const originTop = viewport.top - scroller.scrollTop;
    for (const row of scroller.querySelectorAll<HTMLElement>("[data-timeline-row-id]")) {
      const id = row.dataset.timelineRowId;
      const rect = row.getBoundingClientRect();
      if (id === undefined || rect.width === 0) continue;
      const movable = row.closest<HTMLElement>('[style*="contain"]') ?? row;
      const top = rect.top - currentSlideOffset(movable);
      next.set(id, {
        element: row,
        movable,
        top: top - originTop,
        height: rect.height,
        left: rect.left - viewport.left,
        width: rect.width,
        contentKey: undefined,
      });
      for (const block of row.querySelectorAll<HTMLElement>("[data-plus-motion]")) {
        const innerRect = block.getBoundingClientRect();
        next.set(`${id}\0${block.dataset.plusMotion}`, {
          element: block,
          movable: block,
          top: innerRect.top - currentSlideOffset(block) - rect.top,
          height: innerRect.height,
          left: innerRect.left - viewport.left,
          width: innerRect.width,
          contentKey: block.dataset.plusMotionContent,
        });
      }
    }
    return next;
  };

  const animateGhostExit = (row: MeasuredRow, top: number, opacity: number) => {
    const host = scroller.parentElement;
    if (!host || opacity < 0.05) return;
    const ghost = row.element.cloneNode(true) as HTMLElement;
    for (const node of [ghost, ...ghost.querySelectorAll("*")]) {
      node.removeAttribute("id");
      node.removeAttribute("data-timeline-row-id");
      node.removeAttribute("data-message-id");
    }
    ghost.ariaHidden = "true";
    ghost.inert = true;
    const scrollerRect = scroller.getBoundingClientRect();
    const hostRect = host.getBoundingClientRect();
    const composer = document.querySelector("[data-chat-composer-overlay]");
    const bottom = Math.min(
      scrollerRect.bottom,
      composer?.getBoundingClientRect().top ?? scrollerRect.bottom,
    );
    const layer = document.createElement("div");
    layer.className = "pointer-events-none absolute overflow-clip";
    layer.style.cssText = `top:${scrollerRect.top - hostRect.top}px;left:0;width:${scroller.clientWidth}px;height:${Math.max(0, bottom - scrollerRect.top)}px`;
    ghost.style.cssText = `position:absolute;left:${row.left}px;width:${row.width}px;top:${top - lastScrollTop}px;height:${row.height}px`;
    layer.dataset.plusMotionGhost = "";
    layer.append(ghost);
    host.append(layer);
    const exit = ghost.animate(
      [
        { opacity, transform: "none" },
        { opacity: 0, transform: "translateY(-4px)" },
      ],
      { duration: EXIT_DURATION_MS, easing: "ease-out", fill: "forwards" },
    );
    const cleanup = () => layer.remove();
    exit.finished.then(cleanup, cleanup);
  };

  const resync = () => {
    clearTimeout(deferredMeasureTimer);
    stale = false;
    measured = measure();
    lastScrollTop = scroller.scrollTop;
    lastScrollHeight = scroller.scrollHeight;
  };

  const reveal = createStreamReveal(scroller);
  const follow = attachSmoothFollow(scroller, reveal);

  const handleMutations = (mutations: ReadonlyArray<MutationRecord>) => {
    if (mutations.length > 0 && mutations.every(reveal.isOwnMutation)) return;
    const state = readState();
    reveal.track(state);
    if (!state.animate) {
      clearTimeout(deferredMeasureTimer);
      deferredMeasureTimer = setTimeout(resync, 150);
      stale ||= state.settling === true;
      return;
    }
    if (stale) {
      resync();
      return;
    }
    clearTimeout(deferredMeasureTimer);
    const next = measure();
    const scrollTopNow = scroller.scrollTop;
    const scrollHeightNow = scroller.scrollHeight;
    const viewHeight = scroller.clientHeight;
    const isVisible = (top: number, height: number, base: number) =>
      top + height > base && top < base + viewHeight;
    const now = performance.now();

    let exits = 0;
    for (const [key, row] of measured) {
      if (key.includes("\0") || next.has(key) || state.ids.has(key)) continue;
      if (!isVisible(row.top, row.height, lastScrollTop)) continue;
      const top = row.top + currentSlideOffset(row.movable);
      animateGhostExit(row, top, currentOpacity(row.movable));
      exits += 1;
    }
    if (exits > 0) lastCollapseAt = now;

    const entrances: HTMLElement[] = [];
    const promoted = new Set<string>();
    const replaced = new Set<string>();
    let pushedDown = false;

    for (const [key, before] of measured) {
      const separator = key.indexOf("\0");
      if (separator === -1) continue;
      const rowId = key.slice(0, separator);
      const beforeRow = measured.get(rowId);
      const after = next.get(key);
      if (!beforeRow || !next.has(rowId) || after?.element === before.element) continue;
      const top =
        beforeRow.top +
        currentSlideOffset(beforeRow.movable) +
        before.top +
        currentSlideOffset(before.movable);
      const opacity = currentOpacity(before.movable);

      const successor = before.contentKey === undefined ? undefined : next.get(before.contentKey);
      if (
        !after &&
        successor &&
        before.contentKey !== undefined &&
        !measured.has(before.contentKey)
      ) {
        const from = beforeRow.top + currentSlideOffset(beforeRow.movable) - successor.top;
        slideElement(successor.movable, from + currentSlideOffset(before.movable));
        fadeInElement(successor.movable, 0, opacity);
        promoted.add(before.contentKey);
        continue;
      }
      if (after && after.contentKey === before.contentKey) {
        slideElement(after.movable, before.top + currentSlideOffset(before.movable) - after.top);
        fadeInElement(after.movable, 0, opacity);
        continue;
      }
      animateGhostExit(before, top, opacity);
      if (!after) continue;
      if (before.element.dataset.plusMotion === "tool") replaced.add(rowId);
      enterElement(after.movable, 60);
    }

    const followActive = follow.isActive();
    const streamingGrowthOnly =
      exits === 0 &&
      promoted.size === 0 &&
      replaced.size === 0 &&
      hasStreamingAssistantGrowth(measured, next);

    for (const [key, row] of next) {
      const before = measured.get(key);
      const separator = key.indexOf("\0");
      if (separator !== -1) {
        if (!measured.has(key.slice(0, separator))) continue;
        if (!before) {
          entrances.push(row.movable);
        } else if (before.element === row.element && Math.abs(row.top - before.top) >= 0.5) {
          pushedDown ||= row.top > before.top;
          slideElement(row.movable, before.top - row.top + currentSlideOffset(before.movable));
        }
        continue;
      }
      if (!before) {
        const arrivedAt = state.arrivals.get(key);
        if (promoted.has(key) || arrivedAt === undefined) continue;
        if (now - arrivedAt >= MOUNT_GRACE_MS) continue;
        entrances.push(row.movable);
        continue;
      }
      const displacement = resolveVisibleRowDisplacement({
        contentDelta: row.top - before.top,
        // Avoid double-animating smoothFollow's own frame-by-frame scrollTop glide.
        scrollDelta: followActive ? 0 : scrollTopNow - lastScrollTop,
        contentShrank: !followActive && scrollHeightNow < lastScrollHeight - 0.5,
      });
      if (replaced.has(key)) {
        slideElement(row.movable, 0);
        continue;
      }
      // Rows pushed down by continuous assistant text growth stay locked to the stream edge.
      if (streamingGrowthOnly && displacement > 0) {
        slideElement(row.movable, 0);
        continue;
      }
      if (Math.abs(displacement) < 0.5 || Math.abs(displacement) > viewHeight) continue;
      if (
        !isVisible(before.top, before.height, lastScrollTop) &&
        !isVisible(row.top, row.height, scrollTopNow)
      ) {
        continue;
      }
      pushedDown ||= displacement > 0;
      const delay = displacement < 0 && exits > 0 ? 80 : 0;
      const priorOffset = before.movable === row.movable ? currentSlideOffset(before.movable) : 0;
      slideElement(row.movable, priorOffset - displacement, {
        duration: SLIDE_DURATION_MS,
        easing: EASE_OUT_QUINT,
        delay,
      });
    }

    const entranceDelay = pushedDown ? 90 : exits > 0 ? 60 : 0;
    for (const element of entrances) enterElement(element, entranceDelay);

    measured = next;
    lastScrollTop = scrollTopNow;
    lastScrollHeight = scrollHeightNow;
  };

  let lastUserGestureAt = Number.NEGATIVE_INFINITY;
  const handleGesture = (event: Event) => {
    if (event instanceof PointerEvent && event.buttons === 0) return;
    lastUserGestureAt = performance.now();
  };

  const handleScroll = () => {
    const jump = scroller.scrollTop - lastScrollTop;
    lastScrollTop = scroller.scrollTop;
    const now = performance.now();
    if (follow.isActive()) return;
    if (now - lastCollapseAt > COLLAPSE_RECENTER_MS || now - lastUserGestureAt < 500) return;
    const viewHeight = scroller.clientHeight;
    if (Math.abs(jump) < 0.5 || Math.abs(jump) > viewHeight) return;
    for (const [key, { movable, top, height }] of measured) {
      if (
        key.includes("\0") ||
        top + height < lastScrollTop - viewHeight ||
        top > lastScrollTop + 2 * viewHeight
      ) {
        continue;
      }
      slideElement(movable, currentSlideOffset(movable) + jump);
    }
  };

  const gestures = ["wheel", "touchmove", "pointerdown", "pointermove", "keydown"] as const;
  for (const gesture of gestures) {
    window.addEventListener(gesture, handleGesture, { capture: true, passive: true });
  }

  const observer = new MutationObserver(handleMutations);
  observer.observe(scroller, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["style", "data-timeline-row-id"],
  });
  scroller.addEventListener("scroll", handleScroll, { passive: true });
  handleMutations([]);

  const forget = () => {
    for (const { movable } of measured.values()) {
      slideElement(movable, 0);
      fadeInElement(movable, 0, 1);
    }
    for (const ghost of scroller.parentElement?.querySelectorAll("[data-plus-motion-ghost]") ??
      []) {
      ghost.remove();
    }
    follow.stop();
    reveal.forget();
    measured = new Map();
    lastCollapseAt = Number.NEGATIVE_INFINITY;
    stale = true;
  };

  const dispose = () => {
    clearTimeout(deferredMeasureTimer);
    follow.dispose();
    reveal.stop();
    observer.disconnect();
    scroller.removeEventListener("scroll", handleScroll);
    for (const gesture of gestures) {
      window.removeEventListener(gesture, handleGesture, { capture: true });
    }
  };

  return { dispose, forget };
}
