// oxlint-disable-next-line effecttsgo/node-builtin-import -- Window creation reads persisted settings synchronously before BrowserWindow construction.
import * as NodeFS from "node:fs";

import type * as Electron from "electron";

export const WINDOW_VIBRANCY_SWITCH_ID = "plus.theme.windowVibrancy";
export const WINDOW_VIBRANCY_DEFAULT = false;

export type MacWindowVibrancyOptions = Pick<
  Electron.BrowserWindowConstructorOptions,
  "vibrancy" | "visualEffectState" | "backgroundColor"
>;

export function parseWindowVibrancy(settings: unknown): boolean {
  if (typeof settings !== "object" || settings === null) return WINDOW_VIBRANCY_DEFAULT;
  const plus = (settings as { readonly plus?: unknown }).plus;
  if (typeof plus !== "object" || plus === null) return WINDOW_VIBRANCY_DEFAULT;
  const value = (plus as Record<string, unknown>)[WINDOW_VIBRANCY_SWITCH_ID];
  return typeof value === "boolean" ? value : WINDOW_VIBRANCY_DEFAULT;
}

export function parseWindowVibrancyJson(raw: string): boolean {
  if (raw.trim() === "") return WINDOW_VIBRANCY_DEFAULT;
  try {
    return parseWindowVibrancy(JSON.parse(raw) as unknown);
  } catch {
    return WINDOW_VIBRANCY_DEFAULT;
  }
}

export function readWindowVibrancySync(serverSettingsPath: string): boolean {
  try {
    return parseWindowVibrancyJson(NodeFS.readFileSync(serverSettingsPath, "utf8"));
  } catch {
    return WINDOW_VIBRANCY_DEFAULT;
  }
}

export function resolveMacWindowVibrancyOptions(input: {
  readonly platform: NodeJS.Platform;
  readonly enabled: boolean;
}): MacWindowVibrancyOptions | null {
  if (input.platform !== "darwin" || !input.enabled) return null;
  return {
    vibrancy: "under-window",
    visualEffectState: "active",
    backgroundColor: "#00000000",
  };
}
