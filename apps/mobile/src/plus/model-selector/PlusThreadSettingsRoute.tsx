import { useNavigation, type StaticScreenProps } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useEffect, type ComponentProps } from "react";
import { Platform } from "react-native";

import {
  ExistingThreadSettingsRouteScreen,
  NewTaskThreadSettingsRouteScreen,
  ThreadSettingsPickerScreen,
} from "../../features/threads/ThreadSettingsSheet";
import { useNewTaskFlow } from "../../features/threads/new-task-flow-provider";
import { useMobileFlag } from "../useMobileFlag";
import {
  PlusExistingThreadSettingsRouteScreen,
  PlusNewTaskThreadSettingsRouteScreen,
  PlusThreadSettingsPickerScreen,
} from "./PlusThreadSettingsSheet";

function useApplyCompactSheetDetents(enabled: boolean) {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- updates iOS formSheet detents when the Plus half-sheet switch is enabled
  useEffect(() => {
    if (!enabled || Platform.OS !== "ios") return;
    navigation.setOptions({
      sheetAllowedDetents: [0.58, 0.9],
      sheetExpandsWhenScrolledToEdge: true,
    });
  }, [enabled, navigation]);
}

export function SwitchableThreadSettingsPickerScreen(
  props: ComponentProps<typeof ThreadSettingsPickerScreen>,
) {
  const enabled = useMobileFlag("plus.mobile.modelSelectorSheet", props.environmentId);
  if (
    enabled &&
    props.runtimeMode !== undefined &&
    props.onUpdateRuntimeMode !== undefined &&
    !props.noModel &&
    !props.textGeneration
  ) {
    return (
      <PlusThreadSettingsPickerScreen
        {...props}
        runtimeMode={props.runtimeMode}
        onUpdateRuntimeMode={props.onUpdateRuntimeMode}
      />
    );
  }
  return <ThreadSettingsPickerScreen {...props} />;
}

export function SwitchableExistingThreadSettingsRouteScreen(
  props: StaticScreenProps<
    ComponentProps<typeof ExistingThreadSettingsRouteScreen>["route"]["params"]
  >,
) {
  const enabled = useMobileFlag("plus.mobile.modelSelectorSheet", props.route.params.environmentId);
  useApplyCompactSheetDetents(enabled);
  if (enabled) {
    return <PlusExistingThreadSettingsRouteScreen {...props} />;
  }
  return <ExistingThreadSettingsRouteScreen {...props} />;
}

export function SwitchableNewTaskThreadSettingsRouteScreen() {
  const flow = useNewTaskFlow();
  const enabled = useMobileFlag("plus.mobile.modelSelectorSheet", flow.selectedEnvironmentId);
  useApplyCompactSheetDetents(enabled);
  if (enabled) {
    return <PlusNewTaskThreadSettingsRouteScreen />;
  }
  return <NewTaskThreadSettingsRouteScreen />;
}
