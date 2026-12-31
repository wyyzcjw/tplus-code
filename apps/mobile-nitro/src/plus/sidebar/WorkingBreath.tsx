import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { AnimationCurve, View, type ViewRef } from "nitro-ui-renderer";
import { useEffect, useRef, type ReactNode } from "react";
import { useAppForeground, useIsFocused } from "../../lib/screenState.ts";
import { useNitroPlusFlag } from "../useNitroPlusFlag.ts";

export function WorkingBreath(props: {
  environmentId: EnvironmentId;
  index: number;
  children: ReactNode;
}) {
  const enabled = useNitroPlusFlag(props.environmentId, "plus.workspace.workingBreath");
  const foreground = useAppForeground();
  const focused = useIsFocused();
  const running = enabled && foreground && focused;
  const ref = useRef<ViewRef | null>(null);
  useEffect(() => {
    const view = ref.current;
    if (!running || !view) return;
    let bright = false;
    let animator: ReturnType<ViewRef["animate"]> | undefined;
    function step() {
      if (!view) return;
      const scale = bright ? 1.04 : 0.92;
      animator = view.animate(1.5, AnimationCurve.EaseInOut, () => {
        view.opacity = bright ? 1 : 0.55;
        view.setScale(scale, scale, 1);
      });
      bright = !bright;
      timer = setTimeout(step, 1500);
    }
    let timer = setTimeout(step, (props.index % 7) * 450);
    return () => {
      clearTimeout(timer);
      animator?.stopAnimation(true);
      view.opacity = 1;
      view.setScale(1, 1, 1);
    };
  }, [running, props.index]);
  return running ? <View ref={ref}>{props.children}</View> : props.children;
}
