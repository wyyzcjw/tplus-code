import { type RefObject, useEffect, useEffectEvent } from "react";

/** Dismisses active sidebar search when the user clicks outside the search box and results. */
export function useSidebarSearchDismiss(
  active: boolean,
  inputRef: RefObject<HTMLInputElement | null>,
  clearHistoryRef: RefObject<HTMLButtonElement | null>,
  dismiss: () => void,
) {
  const onClick = useEffectEvent((event: MouseEvent) => {
    const target = event.target;
    const input = inputRef.current;
    if (
      !(target instanceof Element) ||
      !input ||
      input.closest('[role="search"]')?.contains(target) ||
      input.closest("[data-plus-search-field]")?.contains(target) ||
      target.closest('#sidebar-thread-search-results [role="option"]') ||
      target.closest("[data-plus-recent-searches]") ||
      clearHistoryRef.current?.contains(target)
    ) {
      return;
    }
    input.blur();
    dismiss();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listen for document clicks only while search is active so drags and scrolling keep the query
  useEffect(() => {
    if (!active) return;
    const doc = inputRef.current?.ownerDocument;
    if (!doc) return;
    doc.addEventListener("click", onClick, true);
    return () => doc.removeEventListener("click", onClick, true);
  }, [active, inputRef]);
}
