import { describe, expect, it } from "vite-plus/test";

import { createHorizontalSwipe, flightKeyframe } from "./imageFlight";

describe("imageFlight", () => {
  it("computes matching scale and clip-path keyframe from thumbnail rect", () => {
    const frame = flightKeyframe(
      { x: 100, y: 100, width: 400, height: 200 },
      { x: 20, y: 20, width: 40, height: 40 },
      6,
    );
    expect(frame.transform).toContain("scale(0.2)");
    expect(frame.clipPath).toContain("round 30px");
  });

  it("emits a single swipe per horizontal trackpad gesture", () => {
    const directions: Array<-1 | 1> = [];
    const onWheel = createHorizontalSwipe((direction) => directions.push(direction));
    onWheel({ deltaX: 35, deltaY: 2, ctrlKey: false, timeStamp: 10 });
    onWheel({ deltaX: 40, deltaY: 2, ctrlKey: false, timeStamp: 20 });
    onWheel({ deltaX: 50, deltaY: 1, ctrlKey: false, timeStamp: 30 });
    expect(directions).toEqual([1]);

    // After a pause longer than 160ms, a fresh gesture triggers again.
    onWheel({ deltaX: -70, deltaY: 0, ctrlKey: false, timeStamp: 250 });
    expect(directions).toEqual([1, -1]);
  });
});
