# Built-in browser

Open **Browser** in the right panel or select a dev server in **Servers**. Use the toolbar to pick an element, annotate a region for your prompt or record a flow. Set viewport, recording options, default profile and link handling in **Settings → Browser**.

Web and mobile stream tabs from the [host](./remote-access.md#browser-host-setup). Streamed tabs can't use your device's passkeys. On desktop, [forward remote ports](./remote-access.md#browser-on-a-remote-environment) to use your own browser.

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

## Agent browser access

**Settings → Browser → Agent browser access** applies to the next agent session for the environment or project. Turning it off leaves explicit [Claude in Chrome](./providers-claude.md#claude-in-chrome) settings intact. Choose **Take control** before interacting with an agent's tab, then release it to resume.

## Import browser sessions

Close the source browser. In desktop **Settings → Browser → Browser profiles → Add profile**, choose **Import from** and approve any keyring prompt. This copies cookies once. Some sites require another sign-in. Check agent access before importing signed-in sessions.

- **macOS (Safari)**: Requires temporary **Full Disk Access** (grant in System Settings, quit/reopen T3 Code if macOS requires it, then reopen the import wizard). You can revoke Full Disk Access afterward.
- **Windows**: Supports Firefox, Zen, and Helium profiles using standard encryption. Other Chromium browsers use app-bound encryption and cannot be imported.
- Partitioned cookies are skipped on all platforms. Administrators can disable cookie import via [managed policy](./managed-policy.md#other-capabilities).

## Default browser on macOS

Select T3 Code in **System Settings → Desktop & Dock → Default web browser**. Switch back there too. Links open in the active browser panel or a new no-project thread.
