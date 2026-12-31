import { useIsFocused } from "@react-navigation/native";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ReactNode } from "react";
import Animated from "react-native-reanimated";
import { useAppActive, useReduceMotionEnabled } from "../../lib/appState";
import { useLowPowerModeEnabled } from "../power/lowPowerMode";
import { useMobileFlag } from "../useMobileFlag";

export function WorkingBreath(props: {
  environmentId: EnvironmentId;
  index: number;
  children: ReactNode;
}) {
  const enabled = useMobileFlag("plus.workspace.workingBreath", props.environmentId);
  const active = useAppActive();
  const focused = useIsFocused();
  const reduce = useReduceMotionEnabled();
  const lowPower = useLowPowerModeEnabled();
  if (!enabled || !active || !focused || reduce || lowPower) return props.children;
  return (
    <Animated.View
      style={{
        animationName: {
          from: { opacity: 0.55, transform: [{ scale: 0.92 }] },
          to: { opacity: 1, transform: [{ scale: 1.04 }] },
        },
        animationDelay: -(props.index % 7) * 450,
        animationDuration: 1500,
        animationDirection: "alternate",
        animationIterationCount: "infinite",
        animationTimingFunction: "ease-in-out",
      }}
    >
      {props.children}
    </Animated.View>
  );
}
