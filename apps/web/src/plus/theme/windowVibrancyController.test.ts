import { describe, expect, it } from "vite-plus/test";

import {
  shouldApplyWindowVibrancyAttribute,
  WINDOW_VIBRANCY_CSS,
} from "./windowVibrancyController";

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

  it("strips opaque inner shell layers and styles the glass canvas", () => {
    expect(WINDOW_VIBRANCY_CSS).toContain("#root");
    expect(WINDOW_VIBRANCY_CSS).toContain('[data-slot="sidebar-inner"]');
    expect(WINDOW_VIBRANCY_CSS).toContain('[data-slot="sidebar-inset"]');
    expect(WINDOW_VIBRANCY_CSS).toContain("[data-t3e-workspace] > [data-chat-column]");
    expect(WINDOW_VIBRANCY_CSS).toContain("[data-chat-composer-main-surface]");
    expect(WINDOW_VIBRANCY_CSS).toContain("radial-gradient(");
  });
});
