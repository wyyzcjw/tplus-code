import { DEFAULT_SERVER_SETTINGS } from "@t3tools/contracts/settings";
import { isMacPlatform } from "@t3tools/shared/keybindings";

import { isElectron } from "../../env";
import { subscribeRenderedAppearance } from "../../hooks/useTheme";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { themeServerSettingsAtom } from "../../state/server";
import { isPlusEnabled } from "../registry";

export const WINDOW_VIBRANCY_SWITCH_ID = "plus.theme.windowVibrancy";
export const WINDOW_VIBRANCY_STYLE_ID = "tplus-window-vibrancy-style";

export function shouldApplyWindowVibrancyAttribute(input: {
  readonly isDesktopElectron: boolean;
  readonly isMac: boolean;
  readonly enabled: boolean;
}): boolean {
  return input.isDesktopElectron && input.isMac && input.enabled;
}

/**
 * J3-inspired translucent glass layer injected at the end of `<head>` with `#root` ID
 * specificity so it cleanly overrides opaque theme shells (including E1 Plus App's high-
 * specificity `:has(...)` rules) and leaves zero residue when disabled.
 */
export const WINDOW_VIBRANCY_CSS = `
:root[data-plus-vibrancy="true"],
:root[data-plus-vibrancy="true"] body {
  background: transparent !important;
  background-color: transparent !important;
  --glass-blur: 28px;
}

/* One frosted tint under the whole window: the sidebar and 6px panel gutters reveal the blurred macOS desktop directly. */
:root[data-plus-vibrancy="true"] #root {
  --plus-glass-base: color-mix(in srgb, var(--sidebar) 54%, transparent);
  --plus-glass-panel: color-mix(in srgb, var(--background) 48%, transparent);
  --plus-glass-surface: color-mix(in srgb, var(--card) 68%, transparent);
  --plus-glass-rim: color-mix(in srgb, var(--foreground) 10%, transparent);
  --plus-glass-hover: color-mix(in srgb, var(--foreground) 5%, transparent);
  --plus-glass-selected: color-mix(in srgb, var(--foreground) 9%, transparent);
  --plus-glass-highlight: rgb(255 255 255 / 18%);
  background: var(--plus-glass-base) !important;
  transition: filter 200ms ease;
}
:root.dark[data-plus-vibrancy="true"] #root {
  --plus-glass-base: color-mix(in srgb, var(--sidebar) 64%, transparent);
  --plus-glass-panel: color-mix(in srgb, var(--background) 34%, rgb(255 255 255 / 8%));
  --plus-glass-surface: color-mix(in srgb, var(--card) 58%, rgb(255 255 255 / 10%));
  --plus-glass-hover: color-mix(in srgb, var(--foreground) 7%, transparent);
  --plus-glass-selected: color-mix(in srgb, var(--foreground) 13%, transparent);
  --plus-glass-highlight: rgb(255 255 255 / 4%);
}

/* Sidebar and outer workspace shell become transparent over #root's frosted tint, with no heavy divider wall. */
:root[data-plus-vibrancy="true"] #root [data-slot="sidebar-wrapper"],
:root[data-plus-vibrancy="true"] #root [data-slot="sidebar-container"],
:root[data-plus-vibrancy="true"] #root [data-slot="sidebar-inner"],
:root[data-plus-vibrancy="true"] #root [data-sidebar="sidebar"],
:root[data-plus-vibrancy="true"] #root [data-t3e-workspace],
:root[data-plus-vibrancy="true"] #root main[data-slot="sidebar-inset"]:has([data-chat-column]) {
  background: transparent !important;
  background-color: transparent !important;
  box-shadow: none !important;
}
:root[data-plus-vibrancy="true"] #root [data-slot="sidebar-container"] {
  border-color: transparent !important;
}
:root[data-plus-vibrancy="true"] #root [data-slot="sidebar-inner"] {
  border-inline-end: 0 !important;
}

/* Floating glass panel geometry (J3 Verre style): 6px outer gutter, 12px rounded corners, crisp 1px glass rim. */
:root[data-plus-vibrancy="true"] #root [data-slot="sidebar-inset"] {
  margin: 6px 6px 6px 0 !important;
  height: calc(100dvh - 12px) !important;
  min-height: 0 !important;
  border-radius: 12px !important;
}
:root[data-plus-vibrancy="true"] #root [data-state="collapsed"] ~ [data-slot="sidebar-inset"] {
  margin-left: 6px !important;
}
@media (max-width: 767px) {
  :root[data-plus-vibrancy="true"] #root [data-slot="sidebar-inset"] {
    margin-left: 6px !important;
  }
}

/* Strip opaque inner wrappers so nothing blocks the macOS under-window vibrancy behind the panels. */
:root[data-plus-vibrancy="true"] #root [data-slot="sidebar-inset"] > .bg-background,
:root[data-plus-vibrancy="true"] #root [data-slot="sidebar-inset"] [data-chat-header],
:root[data-plus-vibrancy="true"] #root [data-t3e-workspace] > [data-chat-column] > [data-chat-header],
:root[data-plus-vibrancy="true"] #root [data-slot="sidebar-inset"] [data-workspace-area]:not([data-workspace-area="panel"]).bg-background,
:root[data-plus-vibrancy="true"] #root [data-chat-column] .bg-background:not([data-slot="popover-popup"]):not([data-slot="menu-popup"]):not([data-slot="dialog-popup"]):not([data-slot="command-dialog"]),
:root[data-plus-vibrancy="true"] #root [data-slot="sidebar-inset"] [data-thread-details-card],
:root[data-plus-vibrancy="true"] #root [data-right-panel-tabbar],
:root[data-plus-vibrancy="true"] #root [data-right-panel-surface-content] > .bg-background,
:root[data-plus-vibrancy="true"] #root [data-right-panel-surface-content] aside.bg-background,
:root[data-plus-vibrancy="true"] #root [data-right-panel-surface-content] aside .flex-col.bg-background,
:root[data-plus-vibrancy="true"] #root [data-right-panel-surface-content] .flex-1.flex-col.overflow-hidden.bg-background,
:root[data-plus-vibrancy="true"] #root [data-right-panel-surface-content] [data-file-browser-panel],
:root[data-plus-vibrancy="true"] #root [data-right-panel-surface-content] [data-surface-subheader],
:root[data-plus-vibrancy="true"] #root [data-side-chat-pane] > .bg-background,
:root[data-plus-vibrancy="true"] #root [data-preview-view] {
  background: transparent !important;
  background-color: transparent !important;
  background-image: none !important;
}
:root[data-plus-vibrancy="true"] #root [data-slot="sidebar-inset"] [data-chat-header],
:root[data-plus-vibrancy="true"] #root [data-t3e-workspace] > [data-chat-column] > [data-chat-header],
:root[data-plus-vibrancy="true"] #root [data-right-panel-tabbar] {
  box-shadow: none !important;
  border-bottom-color: transparent !important;
}

/* Main conversation, non-chat pages, and inline right panel float as lighter frosted glass cards. */
:root[data-plus-vibrancy="true"] #root main[data-slot="sidebar-inset"]:not(:has([data-chat-column])),
:root[data-plus-vibrancy="true"] #root [data-chat-column],
:root[data-plus-vibrancy="true"] #root [data-t3e-workspace] > [data-chat-column],
:root[data-plus-vibrancy="true"] #root [data-workspace-area="panel"],
:root[data-plus-vibrancy="true"] #root [data-t3e-workspace] [data-preview-panel-mode="inline"] {
  border-radius: 12px !important;
  background-color: var(--plus-glass-panel) !important;
  background-image: radial-gradient(95% 80% at 65% 0%, var(--plus-glass-highlight), transparent 75%) !important;
  box-shadow: inset 0 0 0 1px var(--plus-glass-rim), 0 2px 10px -4px rgb(0 0 0 / 10%) !important;
}

/* Keep a 6px translucent glass gutter between conversation and right panel. */
:root[data-plus-vibrancy="true"] #root [data-workspace-area="panel"] {
  border: 0 !important;
  overflow: hidden !important;
}
:root[data-plus-vibrancy="true"] #root [data-workspace-area="panel"]:not([data-preview-panel-maximized="true"]) {
  margin-inline-start: 6px !important;
}

/* Side chats inside the right panel reuse the panel glass instead of double-tinting. */
:root[data-plus-vibrancy="true"] #root :is([data-workspace-area="panel"], [data-preview-panel-mode="inline"]) [data-chat-column] {
  background: transparent !important;
  background-image: none !important;
  box-shadow: none !important;
  border-radius: 0 !important;
}

/* Keep project-specific tints and status colors independent of the glass palette. */
:root[data-plus-vibrancy="true"] #root [data-sidebar="sidebar"] {
  --contrast-secondary-label: color-mix(in srgb, var(--secondary-label) 72%, var(--sidebar-foreground));
  --contrast-icon-muted: color-mix(in srgb, var(--icon-muted) 78%, var(--sidebar-foreground));
}
:root[data-plus-vibrancy="true"] #root [data-sidebar="sidebar"] [data-sidebar-row][aria-current="page"] {
  background: var(--plus-glass-selected) !important;
  box-shadow: inset 0 0 0 1px var(--plus-glass-rim) !important;
}
:root[data-plus-vibrancy="true"] #root [data-sidebar="sidebar"] [data-thread-item]:not([data-plus-tinted="true"]) > [data-sidebar-row]:not([aria-current="page"]):hover,
:root[data-plus-vibrancy="true"] #root [data-sidebar="sidebar"] button[class*="group/new-chat"]:hover {
  background: var(--plus-glass-hover) !important;
}
:root[data-plus-vibrancy="true"] #root [data-sidebar="sidebar"] button[class*="group/new-chat"],
:root[data-plus-vibrancy="true"] #root [data-chat-column] [data-v2-item-type="approval_request"] {
  background-color: var(--plus-glass-surface) !important;
  border-color: var(--plus-glass-rim) !important;
}
:root[data-plus-vibrancy="true"] #root [data-user-message-bubble] {
  background-color: var(--plus-glass-selected) !important;
}

/* Composer floats as a frosted glass pill (beats opaque E1 composer-host fill). */
:root[data-plus-vibrancy="true"] #root [data-slot="composer-host"] {
  background: transparent !important;
  box-shadow: none !important;
}
:root[data-plus-vibrancy="true"] #root [data-slot="composer-host"]::before,
:root[data-plus-vibrancy="true"] #root [data-slot="composer-host"]::after,
:root[data-plus-vibrancy="true"] #root [data-chat-composer-main-surface]::before,
:root[data-plus-vibrancy="true"] #root [data-chat-composer-main-surface]::after {
  background: transparent !important;
  border-color: transparent !important;
  box-shadow: none !important;
}
:root[data-plus-vibrancy="true"] #root [data-chat-composer-main-surface] {
  background: var(--plus-glass-surface) !important;
  box-shadow: inset 0 0 0 1px var(--plus-glass-rim) !important;
  -webkit-backdrop-filter: blur(24px);
  backdrop-filter: blur(24px);
}
:root[data-plus-vibrancy="true"] #root [data-chat-composer-main-surface]:focus-within {
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--foreground) 22%, transparent) !important;
}

/* Conversation fades softly before the translucent composer so scrolled text stays clean. */
:root[data-plus-vibrancy="true"] #root [data-chat-canvas] .messages-timeline-scroll {
  mask-position: top, bottom, right !important;
  mask-repeat: no-repeat !important;
  --plus-vibrancy-fade:
    linear-gradient(
      to bottom,
      transparent 0%,
      rgb(0 0 0 / 10%) 10%,
      rgb(0 0 0 / 30%) 24%,
      rgb(0 0 0 / 58%) 42%,
      rgb(0 0 0 / 82%) 62%,
      rgb(0 0 0 / 96%) 82%,
      black 100%
    ),
    linear-gradient(
      to bottom,
      black calc(100% - var(--chat-composer-overlay-height, 98px) - 32px),
      transparent calc(100% - var(--chat-composer-overlay-height, 98px) + 8px)
    ),
    linear-gradient(black, black);
  -webkit-mask-image: var(--plus-vibrancy-fade) !important;
  mask-image: var(--plus-vibrancy-fade) !important;
}
:root[data-plus-vibrancy="true"] #root [data-chat-canvas]:has([data-chat-composer-overlay]) .messages-timeline-scroll:not(.topbar-scroll-fade) {
  mask-size: 100% 0, 100% 100%, var(--app-scrollbar-width, 10px) 100% !important;
}

/* Floating menus and popovers stay nearly opaque so underlying text never competes. */
:root[data-plus-vibrancy="true"] :is(
  [data-slot="popover-popup"],
  [data-slot="menu-popup"],
  [data-slot="select-popup"],
  [data-slot="combobox-popup"],
  [data-slot="tooltip-popup"],
  [data-slot="preview-card-popup"]
) {
  --glass-opacity: 96% !important;
}

/* Blur the translucent app shell itself when the image lightbox opens. */
:root[data-plus-vibrancy="true"] body:has([data-slot="dialog-backdrop"]:not(.dialog-backdrop):not([data-starting-style]):not([data-ending-style]):not([data-image-leaving])) #root {
  filter: blur(14px);
}
`.trim();

function ensureVibrancyStyleElement(active: boolean): void {
  const existing = document.getElementById(WINDOW_VIBRANCY_STYLE_ID);
  if (!active) {
    existing?.remove();
    return;
  }
  const style = existing instanceof HTMLStyleElement ? existing : document.createElement("style");
  style.id = WINDOW_VIBRANCY_STYLE_ID;
  if (style.textContent !== WINDOW_VIBRANCY_CSS) {
    style.textContent = WINDOW_VIBRANCY_CSS;
  }
  // Always keep this stylesheet last in <head> so dynamic theme updates do not shadow it.
  if (style.parentElement !== document.head || document.head.lastElementChild !== style) {
    document.head.append(style);
  }
}

export function startPlusWindowVibrancy(): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  const isMac = typeof navigator !== "undefined" && isMacPlatform(navigator.platform);
  let active = false;

  const sync = () => {
    const settings = appAtomRegistry.get(themeServerSettingsAtom);
    if (settings === DEFAULT_SERVER_SETTINGS) return;
    active = shouldApplyWindowVibrancyAttribute({
      isDesktopElectron: isElectron,
      isMac,
      enabled: isPlusEnabled(settings.plus, WINDOW_VIBRANCY_SWITCH_ID),
    });
    if (active) {
      document.documentElement.dataset.plusVibrancy = "true";
    } else {
      delete document.documentElement.dataset.plusVibrancy;
    }
    ensureVibrancyStyleElement(active);
  };

  const unsubscribeSettings = appAtomRegistry.subscribe(themeServerSettingsAtom, sync);
  const unsubscribeAppearance = subscribeRenderedAppearance(() => {
    if (active) ensureVibrancyStyleElement(true);
  });
  sync();
  return () => {
    unsubscribeSettings();
    unsubscribeAppearance();
    delete document.documentElement.dataset.plusVibrancy;
    ensureVibrancyStyleElement(false);
  };
}
