import { isDuoDevice, type DeviceType } from "../../lib/device-type";

export const PLUS_COLLAPSIBLE_TAB_BAR_FLAG = "plus.mobile.collapsibleTabBar";
export const PLUS_COMPOSE_TAB_SCREEN_KEY = "compose";

export interface CollapsibleNativeTabBarInput {
  readonly featureEnabled: boolean;
  readonly nativeLiquidGlassSupported: boolean;
  readonly platformOS: string;
  readonly deviceType: DeviceType;
  readonly usesSplitView: boolean;
}

export function shouldUseCollapsibleNativeTabBar(input: CollapsibleNativeTabBarInput): boolean {
  return (
    input.featureEnabled &&
    input.nativeLiquidGlassSupported &&
    input.platformOS === "ios" &&
    input.deviceType !== "pad" &&
    !input.usesSplitView &&
    !isDuoDevice(input.deviceType)
  );
}
