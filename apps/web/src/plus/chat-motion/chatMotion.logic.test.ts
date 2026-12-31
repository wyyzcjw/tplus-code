import { describe, expect, it } from "vite-plus/test";

import { stepCriticallyDampedScroll } from "./smoothFollow";
import { maxRevealDescentPxPerSec, resolveRevealSpeed } from "./streamReveal.logic";
import { resolveLiveArrivedRowIds, resolveVisibleRowDisplacement } from "./timelineMotion.logic";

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
      resolveVisibleRowDisplacement({ contentDelta: 24, scrollDelta: 10, contentShrank: false }),
    ).toBe(14);
    expect(resolveLiveArrivedRowIds(new Set(), ["r1"], false)).toEqual([]);
    expect(resolveLiveArrivedRowIds(new Set(), ["r1"], true)).toEqual(["r1"]);
    expect(
      resolveLiveArrivedRowIds(new Set(["r1", "r2"]), ["r0", "r1", "r2", "r3"], false),
    ).toEqual(["r3"]);
  });

  it("advances critically damped scroll monotonically toward target", () => {
    const next = stepCriticallyDampedScroll({ position: 0, velocity: 0 }, 200, 0.05);
    expect(next.position).toBeGreaterThan(0);
    expect(next.position).toBeLessThan(200);
    expect(next.velocity).toBeGreaterThan(0);
  });
});
