import { describe, expect, it } from "vite-plus/test";

import {
  parseWindowVibrancy,
  parseWindowVibrancyJson,
  resolveMacWindowVibrancyOptions,
} from "./windowVibrancy.ts";

describe("windowVibrancy", () => {
  it("defaults off and reads boolean values from settings.plus", () => {
    expect(parseWindowVibrancy(undefined)).toBe(false);
    expect(parseWindowVibrancy({})).toBe(false);
    expect(parseWindowVibrancy({ plus: {} })).toBe(false);
    expect(parseWindowVibrancy({ plus: { "plus.theme.windowVibrancy": "yes" } })).toBe(false);
    expect(parseWindowVibrancy({ plus: { "plus.theme.windowVibrancy": true } })).toBe(true);
    expect(parseWindowVibrancyJson('{"plus":{"plus.theme.windowVibrancy":true}}')).toBe(true);
    expect(parseWindowVibrancyJson("{invalid")).toBe(false);
  });

  it("returns under-window vibrancy options only on macOS when enabled", () => {
    expect(resolveMacWindowVibrancyOptions({ platform: "darwin", enabled: false })).toBeNull();
    expect(resolveMacWindowVibrancyOptions({ platform: "linux", enabled: true })).toBeNull();
    expect(resolveMacWindowVibrancyOptions({ platform: "win32", enabled: true })).toBeNull();
    expect(resolveMacWindowVibrancyOptions({ platform: "darwin", enabled: true })).toEqual({
      vibrancy: "under-window",
      visualEffectState: "active",
      backgroundColor: "#00000000",
    });
  });
});
