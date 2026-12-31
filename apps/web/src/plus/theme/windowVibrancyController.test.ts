import { describe, expect, it } from "vite-plus/test";

import { shouldApplyWindowVibrancyAttribute } from "./windowVibrancyController";

describe("windowVibrancyController", () => {
  it("applies the vibrancy attribute only on macOS Electron when enabled", () => {
    expect(
      shouldApplyWindowVibrancyAttribute({
        isDesktopElectron: true,
        isMac: true,
        enabled: true,
      }),
    ).toBe(true);
    expect(
      shouldApplyWindowVibrancyAttribute({
        isDesktopElectron: true,
        isMac: true,
        enabled: false,
      }),
    ).toBe(false);
    expect(
      shouldApplyWindowVibrancyAttribute({
        isDesktopElectron: false,
        isMac: true,
        enabled: true,
      }),
    ).toBe(false);
    expect(
      shouldApplyWindowVibrancyAttribute({
        isDesktopElectron: true,
        isMac: false,
        enabled: true,
      }),
    ).toBe(false);
  });
});
