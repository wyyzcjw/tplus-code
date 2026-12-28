# Built-in browser

T3 Code includes a built-in preview browser beside your conversation so you and your agents can inspect local dev servers, annotate UI issues, record flows, and test web apps without leaving the thread.

## Open and navigate

- Open the right panel in a thread and choose **Browser** (or click a running dev server in the thread's **Servers** list).
- **Local vs. remote**: On the desktop app, tabs for your local environment run natively. On web, mobile, or remote environments, tabs stream from the host's headless Chromium (~120 MB one-time download; see [Browser host setup](./remote-access.md#browser-host-setup)). On desktop, tabs you open for a remote environment can also load locally over the [preview tunnel](./remote-access.md#browser-on-a-remote-environment).
- **Passkeys**: Streamed tabs can't use passkeys from the device you're viewing on. If nothing answers a passkey sign-in or registration you start, it fails after about 30 seconds. Use another sign-in method or your own browser.
- **Find on page**: Press `mod+f` inside a desktop browser tab (or use its **⋮** menu if the page intercepts `mod+f`).
- **Default browser (macOS)**: You can set the desktop app as your [default web browser](./default-browser.md).
- **From the terminal**: On Linux hosts, pages that commands in a thread's terminal open, like sign-in links, can open as tabs here. On the desktop app this follows **Open links in** ([details](./terminal.md#links-that-open-a-browser)).

## Profiles, viewports, and settings

Configure defaults in **Settings → Browser**:

- **Browser profiles**: Maintain separate cookie/storage profiles and set a **Default browser profile**. Desktop users can copy signed-in cookies from Chrome, Safari, Firefox, Zen, or Helium ([Import browser sessions](./browser-import.md)).
- **Viewport, zoom & appearance**: Set **Default browser viewport** (fill, freeform, or phone/tablet presets with portrait/landscape rotation), **Default browser zoom**, and **Default browser appearance** (system/light/dark).
- **Links & search**: Configure **Open links in** and **Search engine**.

## Connect a Chrome tab on macOS (Beta)

To use a site where you are already signed in, enable **Settings → TPlus Code → Workspace → Connect to Chrome** in the macOS desktop app. Open a new, regular browser tab in the primary environment and choose **Connect to Chrome**.

1. On first use, choose **Show extension in Finder**. In Chrome, open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select the **TPlus Chrome** folder. Leave that folder in place.
2. Choose **Copy pairing code**. Open the TPlus Code extension on the Chrome tab you want to share, paste the code within two minutes, and confirm. Only use a code you generated on this Mac.
3. Hover, click, scroll, type, go back or forward, and reload from the panel. These actions affect the actual Chrome tab, including when you sign out or change accounts. Chrome shows a debugging notice while connected. Use Chrome to open other sites, switch tabs, or respond to browser dialogs.

**Upgrading from extension 1.0** — Choose **Show extension in Finder** again to refresh the files. In `chrome://extensions`, reload TPlus Code and approve the new scripting permission. Reconnect to see the element picker.

Choose **Annotate preview**, hover to highlight an element, then click to inspect it without activating it. You can copy its selector and review its dimensions, a simplified HTML snippet, selected computed styles, and any available React development location. Add a comment, optionally include the cropped screenshot, then choose **Attach to chat** or **Send now**. Review the crop for private information first. Form fields have no crop option.

Element inspection works on the origin you paired, including same-origin frames and open shadow roots. Paths use `>> frame >>` and `>>>` to mark those boundaries. After navigating to another origin, reconnect there to inspect its elements. Cross-origin frames and closed shadow roots can only be picked as containers.

Only the local panel sees the shared page by default. **Share with agents and preview viewers** gives anyone with access to that preview a live view and control of the tab, including later pages you visit. This requires a desktop-hosted preview and agent browser access for the project. Agents can target visible controls by name and role on the paired site, or use screenshots and coordinates. The controls omit existing input values, but the live view still shows anything visible on screen.

Stop sharing with viewers separately, or choose **Disconnect** to end the entire connection. Closing the panel or stopping the extension also disconnects. The Chrome tab stays open. Connecting again requires a new code. The built-in browser's own login state stays separate.

## Pick elements, annotate, and record

- **Element picker & annotations**: Pick elements or annotate regions on the page to attach them directly into the composer as inline context chips.
- **Screen recordings**: Record browser interactions directly from the tab toolbar. Configure **Browser recording frame rate**, **Show key presses in recordings**, and **Show mouse presses in recordings** in **Settings → Browser**.

## Agent browser access

Agents can open tabs, navigate, click, type, inspect accessibility snapshots, and take screenshots using T3 Code's `preview_*` tools.

- Toggle **Settings → Browser → Agent browser access** (per environment or project override; takes effect when the next agent session starts). When it is off, T3 Code also stops turning on [Claude in Chrome](./providers-claude.md#claude-in-chrome) automatically. Your own Claude in Chrome settings, such as `--chrome`, still apply.
- **Floating preview**: By default, agent-opened tabs float over chat, and closing the right panel floats its browser tab (**Settings → Browser → Auto-show floating preview**). Turn this off to open agent tabs in the right panel instead and to close the panel without a float.
- **Take control**: Click **Take control** before interacting with an agent's tab, and release control when you want the agent to resume.
