import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useEffect, useRef, type ReactNode } from "react";
import { usePlusFlag } from "../usePlusFlag";
import "./workingBreath.css";

export function WorkingBreath(props: {
  environmentId: EnvironmentId;
  index: number;
  children: ReactNode;
}) {
  const enabled = usePlusFlag(props.environmentId, "plus.workspace.workingBreath");
  const ref = useRef<HTMLSpanElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Stop compositor animations outside the viewport or in a hidden window.
  useEffect(() => {
    const node = ref.current;
    if (!enabled || !node) return;
    let visible = false;
    function sync() {
      node?.toggleAttribute("data-running", visible && !document.hidden);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting === true;
      sync();
    });
    observer.observe(node);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [enabled]);
  return enabled ? (
    <span
      ref={ref}
      data-plus-working-breath=""
      style={{ animationDelay: `-${(props.index % 7) * 450}ms` }}
    >
      {props.children}
    </span>
  ) : (
    props.children
  );
}
