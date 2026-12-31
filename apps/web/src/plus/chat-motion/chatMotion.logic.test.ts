import { describe, expect, it } from "vite-plus/test";

import { isStaleBottomFollowRetry, stepCriticallyDampedScroll } from "./smoothFollow";
import { maxRevealDescentPxPerSec, resolveRevealSpeed } from "./streamReveal.logic";
import {
  resolveAnimationProgress,
  resolveLiveArrivedRowIds,
  resolveVisibleRowDisplacement,
} from "./timelineMotion.logic";

describe("chat-motion logic", () => {
  it("computes reveal speed and max descent rate cleanly", () => {
    expect(
      resolveRevealSpeed({ remainingChars: 600, intervalMs: 500, finished: false }),
    ).toBeGreaterThanOrEqual(120);
    expect(
      resolveRevealSpeed({ remainingChars: 1_800, intervalMs: 500, finished: true }),
    ).toBeGreaterThan(
      resolveRevealSpeed({ remainingChars: 1_800, intervalMs: 1_200, finished: false }),
    );
    expect(
      maxRevealDescentPxPerSec({ remainingHeight: 200, finished: true }),
    ).toBeGreaterThanOrEqual(700);
  });

  it("ignores pure scroll displacement and detects newly arrived live rows", () => {
    expect(
      resolveVisibleRowDisplacement({ contentDelta: 0, scrollDelta: 40, contentShrank: false }),
    ).toBe(0);
    expect(
      resolveVisibleRowDisplacement({ contentDelta: 0, scrollDelta: 12, contentShrank: true }),
    ).toBe(0);
    expect(
      resolveVisibleRowDisplacement({ contentDelta: 0, scrollDelta: -24, contentShrank: true }),
    ).toBe(24);
    expect(
      resolveVisibleRowDisplacement({ contentDelta: 24, scrollDelta: 10, contentShrank: false }),
    ).toBe(14);
    expect(resolveLiveArrivedRowIds(new Set(), ["r1"], false)).toEqual([]);
    expect(resolveLiveArrivedRowIds(new Set(), ["r1"], true)).toEqual(["r1"]);
    expect(
      resolveLiveArrivedRowIds(new Set(["r1", "r2"]), ["r0", "r1", "r2", "r3"], false),
    ).toEqual(["r3"]);
  });

  it("treats delayed or pending fill-backwards animations as 0 progress instead of finished", () => {
    expect(
      resolveAnimationProgress({ playState: "running", progress: null, localTime: 20, delay: 80 }),
    ).toBe(0);
    expect(
      resolveAnimationProgress({ playState: "running", progress: null, localTime: null, delay: 0 }),
    ).toBe(0);
    expect(
      resolveAnimationProgress({ playState: "running", progress: 0.4, localTime: 120, delay: 80 }),
    ).toBe(0.4);
    expect(
      resolveAnimationProgress({ playState: "finished", progress: null, localTime: 300, delay: 0 }),
    ).toBe(1);
  });

  it("advances critically damped scroll monotonically toward target and filters stale bottom retries", () => {
    const next = stepCriticallyDampedScroll({ position: 0, velocity: 0 }, 200, 0.05);
    expect(next.position).toBeGreaterThan(0);
    expect(next.position).toBeLessThan(200);
    expect(next.velocity).toBeGreaterThan(0);

    expect(
      isStaleBottomFollowRetry({
        goal: 1_000,
        maxScrollTop: 1_032,
        currentScrollTop: 1_016,
        activeTarget: 1_000,
        stickyEnd: true,
        active: true,
        resizing: false,
      }),
    ).toBe(true);
    expect(
      isStaleBottomFollowRetry({
        goal: 200,
        maxScrollTop: 1_032,
        currentScrollTop: 1_016,
        activeTarget: 1_000,
        stickyEnd: true,
        active: true,
        resizing: false,
      }),
    ).toBe(false);
    expect(
      isStaleBottomFollowRetry({
        goal: 1_000,
        maxScrollTop: 1_032,
        currentScrollTop: 1_016,
        activeTarget: 1_000,
        stickyEnd: true,
        active: true,
        resizing: true,
      }),
    ).toBe(false);
  });
});
