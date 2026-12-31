import { isMacPlatform } from "@t3tools/shared/keybindings";

export const RIGHT_COMMAND_SHORTCUT_LABEL = "Right ⌘";

export function isRightCommandDictationSupported(): boolean {
  return typeof navigator !== "undefined" && isMacPlatform(navigator.platform);
}

export function isBareRightCommandPress(event: KeyboardEvent): boolean {
  return (
    isRightCommandDictationSupported() &&
    event.code === "MetaRight" &&
    !event.repeat &&
    !event.shiftKey &&
    !event.ctrlKey &&
    !event.altKey
  );
}

/** Tracks a right-Command press until release, cancelling if combined with another key or click. */
export function trackRightCommandPress(
  view: Window,
  handlers: {
    readonly onChord?: () => void;
    readonly onRelease?: () => void;
    readonly onBlur?: () => void;
  },
) {
  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  const finish = (callback?: () => void) => {
    controller.abort();
    callback?.();
  };
  view.addEventListener(
    "keydown",
    (event) => {
      if (event.code !== "MetaRight") finish(handlers.onChord);
    },
    options,
  );
  view.addEventListener("pointerdown", () => finish(handlers.onChord), options);
  view.addEventListener(
    "keyup",
    (event) => {
      if (event.code === "MetaRight") finish(handlers.onRelease);
    },
    options,
  );
  view.addEventListener("blur", () => finish(handlers.onBlur), options);
}
