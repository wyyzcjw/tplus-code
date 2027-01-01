import { Platform } from "react-native";

import { NATIVE_LIQUID_GLASS_SUPPORTED } from "../../native/native-glass";
import { useDeviceType } from "../../native/native-layout-metrics";
import { useAdaptiveWorkspaceLayout } from "../../features/layout/adaptive-workspace-context";
import { useMobileFlag } from "../useMobileFlag";
import {
  PLUS_COLLAPSIBLE_TAB_BAR_FLAG,
  PLUS_COMPOSE_TAB_SCREEN_KEY,
  shouldUseCollapsibleNativeTabBar,
} from "./PlusCollapsibleTabBar.logic";

export {
  PLUS_COLLAPSIBLE_TAB_BAR_FLAG,
  PLUS_COMPOSE_TAB_SCREEN_KEY,
  shouldUseCollapsibleNativeTabBar,
};

/**
 * Enables UIKit's native iOS 26/27 Liquid Glass tab bar with scroll-down minimization
 * (`tabBarMinimizeBehavior: "onScrollDown"`) and a prominent Compose action tab
 * (`prominentScreenKey: "compose"` on iOS 27+, `role: "search"` on iOS 26.1+) on compact iPhones.
 *
 * When disabled (or Vanilla preset), returns `false` and restores the upstream `WorkspaceTabDock`.
 */
export function useCollapsibleNativeTabBar(): boolean {
  const featureEnabled = useMobileFlag(PLUS_COLLAPSIBLE_TAB_BAR_FLAG, null);
  const { layout } = useAdaptiveWorkspaceLayout();
  const deviceType = useDeviceType();
  return shouldUseCollapsibleNativeTabBar({
    featureEnabled,
    nativeLiquidGlassSupported: NATIVE_LIQUID_GLASS_SUPPORTED,
    platformOS: Platform.OS,
    deviceType,
    usesSplitView: layout.usesSplitView,
  });
}
