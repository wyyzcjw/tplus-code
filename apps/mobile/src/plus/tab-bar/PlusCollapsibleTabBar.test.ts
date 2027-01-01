import { describe, expect, it } from "vite-plus/test";

import { shouldUseCollapsibleNativeTabBar } from "./PlusCollapsibleTabBar.logic";

describe("shouldUseCollapsibleNativeTabBar", () => {
  it("enables native collapsible tab bar on compact Liquid Glass iPhone when flag is on", () => {
    expect(
      shouldUseCollapsibleNativeTabBar({
        featureEnabled: true,
        nativeLiquidGlassSupported: true,
        platformOS: "ios",
        deviceType: "phone",
        usesSplitView: false,
      }),
    ).toBe(true);
  });

  it("returns false when Plus switch is off (Vanilla fallback)", () => {
    expect(
      shouldUseCollapsibleNativeTabBar({
        featureEnabled: false,
        nativeLiquidGlassSupported: true,
        platformOS: "ios",
        deviceType: "phone",
        usesSplitView: false,
      }),
    ).toBe(false);
  });

  it("returns false when native Liquid Glass is unavailable or on iPad/Duo/split/Android", () => {
    expect(
      shouldUseCollapsibleNativeTabBar({
        featureEnabled: true,
        nativeLiquidGlassSupported: false,
        platformOS: "ios",
        deviceType: "phone",
        usesSplitView: false,
      }),
    ).toBe(false);
    expect(
      shouldUseCollapsibleNativeTabBar({
        featureEnabled: true,
        nativeLiquidGlassSupported: true,
        platformOS: "ios",
        deviceType: "pad",
        usesSplitView: false,
      }),
    ).toBe(false);
    expect(
      shouldUseCollapsibleNativeTabBar({
        featureEnabled: true,
        nativeLiquidGlassSupported: true,
        platformOS: "ios",
        deviceType: "phone",
        usesSplitView: true,
      }),
    ).toBe(false);
    expect(
      shouldUseCollapsibleNativeTabBar({
        featureEnabled: true,
        nativeLiquidGlassSupported: true,
        platformOS: "ios",
        deviceType: "duo-unfolded",
        usesSplitView: false,
      }),
    ).toBe(false);
    expect(
      shouldUseCollapsibleNativeTabBar({
        featureEnabled: true,
        nativeLiquidGlassSupported: true,
        platformOS: "android",
        deviceType: "phone",
        usesSplitView: false,
      }),
    ).toBe(false);
  });
});
