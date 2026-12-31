import { describe, expect, it } from "vite-plus/test";

import {
  ACTIVITY_MIN_DURATION_MS,
  THINKING_DELAY_MS,
  advanceSmoothedActivity,
} from "./activitySmoothing.ts";

describe("advanceSmoothedActivity", () => {
  it("keeps a tool label visible for at least the minimum duration", () => {
    let clock = 1_000;
    const first = advanceSmoothedActivity(
      null,
      {
        threadKey: "env:t1",
        scope: "g1",
        key: "tool-1",
        content: "Read file",
        thinking: false,
        isTurnStart: false,
        deadlinePassed: false,
      },
      () => clock,
    );
    expect(first.key).toBe("tool-1");
    expect(first.until).toBe(1_000 + ACTIVITY_MIN_DURATION_MS);

    clock = 1_400;
    const held = advanceSmoothedActivity(
      first,
      {
        threadKey: "env:t1",
        scope: "g1",
        key: "tool-2",
        content: "Edit file",
        thinking: false,
        isTurnStart: false,
        deadlinePassed: false,
      },
      () => clock,
    );
    expect(held.key).toBe("tool-1");

    clock = 2_100;
    const advanced = advanceSmoothedActivity(
      held,
      {
        threadKey: "env:t1",
        scope: "g1",
        key: "tool-2",
        content: "Edit file",
        thinking: false,
        isTurnStart: false,
        deadlinePassed: true,
      },
      () => clock,
    );
    expect(advanced.key).toBe("tool-2");
    expect(advanced.previous?.key).toBe("tool-1");
  });

  it("delays brief thinking flashes between tools", () => {
    let clock = 5_000;
    const tool = advanceSmoothedActivity(
      null,
      {
        threadKey: "env:t1",
        scope: "g1",
        key: "tool-1",
        content: "Search",
        thinking: false,
        isTurnStart: false,
        deadlinePassed: false,
      },
      () => clock,
    );

    clock = 5_500;
    const waiting = advanceSmoothedActivity(
      tool,
      {
        threadKey: "env:t1",
        scope: "g1",
        key: "reasoning",
        content: "Thinking",
        thinking: true,
        isTurnStart: false,
        deadlinePassed: false,
      },
      () => clock,
    );
    expect(waiting.key).toBe("tool-1");
    expect(waiting.until).toBe(5_000 + ACTIVITY_MIN_DURATION_MS + THINKING_DELAY_MS);

    clock = 5_700;
    const nextTool = advanceSmoothedActivity(
      waiting,
      {
        threadKey: "env:t1",
        scope: "g1",
        key: "tool-2",
        content: "Write",
        thinking: false,
        isTurnStart: false,
        deadlinePassed: false,
      },
      () => clock,
    );
    expect(nextTool.until).toBe(5_000 + ACTIVITY_MIN_DURATION_MS);
  });

  it("yields immediately when switching to a new group scope", () => {
    let clock = 10_000;
    const tool = advanceSmoothedActivity(
      null,
      {
        threadKey: "env:t1",
        scope: "g1",
        key: "tool-1",
        content: "Bash",
        thinking: false,
        isTurnStart: false,
        deadlinePassed: false,
      },
      () => clock,
    );

    clock = 10_100;
    const nextScope = advanceSmoothedActivity(
      tool,
      {
        threadKey: "env:t1",
        scope: "g2",
        key: "tool-2",
        content: "Read",
        thinking: false,
        isTurnStart: false,
        deadlinePassed: false,
      },
      () => clock,
    );
    expect(nextScope.key).toBe("tool-2");
    expect(nextScope.scope).toBe("g2");
  });
});
