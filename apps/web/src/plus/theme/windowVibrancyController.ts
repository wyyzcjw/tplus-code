import { DEFAULT_SERVER_SETTINGS } from "@t3tools/contracts/settings";
import { isMacPlatform } from "@t3tools/shared/keybindings";

import { isElectron } from "../../env";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { themeServerSettingsAtom } from "../../state/server";
import { isPlusEnabled } from "../registry";

export const WINDOW_VIBRANCY_SWITCH_ID = "plus.theme.windowVibrancy";

export function shouldApplyWindowVibrancyAttribute(input: {
  readonly isDesktopElectron: boolean;
  readonly isMac: boolean;
  readonly enabled: boolean;
}): boolean {
  return input.isDesktopElectron && input.isMac && input.enabled;
}

export function startPlusWindowVibrancy(): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  const isMac = typeof navigator !== "undefined" && isMacPlatform(navigator.platform);

  const sync = () => {
    const settings = appAtomRegistry.get(themeServerSettingsAtom);
    if (settings === DEFAULT_SERVER_SETTINGS) return;
    const active = shouldApplyWindowVibrancyAttribute({
      isDesktopElectron: isElectron,
      isMac,
      enabled: isPlusEnabled(settings.plus, WINDOW_VIBRANCY_SWITCH_ID),
    });
    if (active) {
      document.documentElement.dataset.plusVibrancy = "true";
    } else {
      delete document.documentElement.dataset.plusVibrancy;
    }
  };

  const unsubscribe = appAtomRegistry.subscribe(themeServerSettingsAtom, sync);
  sync();
  return () => {
    unsubscribe();
    delete document.documentElement.dataset.plusVibrancy;
  };
}
