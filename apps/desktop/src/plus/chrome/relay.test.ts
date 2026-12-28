import * as NodeWS from "@effect/platform-node/NodeWS";
import { expect, it } from "vite-plus/test";
import { startChromeRelay } from "./relay.ts";

it("keeps the tab private until explicitly shared, revokes the guest, and closes with its panel", async () => {
  const { port, viewer, code } = await startChromeRelay();
  const [, key, proof] = code.split(".");
  const connect = async (origin: string) => {
    const socket = new NodeWS.WebSocket("ws://127.0.0.1:" + port, { origin });
    await new Promise<void>((resolve, reject) => {
      socket.once("open", resolve);
      socket.once("error", reject);
    });
    return socket;
  };
  const message = (socket: NodeWS.WebSocket) =>
    new Promise<string>((resolve) =>
      socket.once("message", (data: Buffer) => resolve(data.toString())),
    );
  const closed = (socket: NodeWS.WebSocket) =>
    new Promise<void>((resolve) => socket.once("close", () => resolve()));
  const panel = await connect("tplus://app");
  try {
    panel.send(viewer);
    expect(await message(panel)).toBe("ready");
    const wrong = await connect("https://example.org");
    wrong.send(key!);
    await closed(wrong);

    const chrome = await connect("chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    chrome.send(key!);
    expect(await message(chrome)).toBe(proof);
    chrome.send("dom:ready");
    expect(await message(panel)).toBe("dom:ready");
    chrome.send("/9j/frame");
    expect(await message(panel)).toBe("/9j/frame");

    const unauthorized = await connect("null");
    unauthorized.send(key!);
    await closed(unauthorized);
    panel.send("grant");
    const grant = (await message(panel)).slice("grant:".length);
    const guest = await connect("null");
    const granted = message(panel);
    const watch = message(chrome);
    const initial = message(guest);
    guest.send(grant);
    const generation = (await watch).slice("watch:".length);
    expect(generation).toBeTruthy();
    expect(await initial).toBe("/9j/frame");
    expect(await granted).toBe("granted");
    chrome.send('inspect:{"id":42}');
    expect(await message(panel)).toBe('inspect:{"id":42}');
    chrome.send("tree:old:stale");
    chrome.send("tree:" + generation + ":[]");
    expect(await message(guest)).toBe("tree:[]");
    guest.send('{"type":"inspect"}');
    guest.send("watch:forged");
    guest.send('{"type":"node","watch":"forged","action":"click"}');
    expect(await message(chrome)).toBe(
      JSON.stringify({ type: "node", watch: generation, action: "click" }),
    );
    guest.send('{"type":"key","key":"Tab"}');
    expect(await message(chrome)).toBe(
      JSON.stringify({ type: "key", key: "Tab", watch: generation }),
    );
    const revoked = closed(guest);
    const unwatched = message(chrome);
    const denied = message(panel);
    panel.send("revoke");
    expect(await unwatched).toBe("watch:");
    expect(await denied).toBe("revoked");
    await revoked;
    const reused = await connect("null");
    reused.send(grant);
    await closed(reused);
    const detached = closed(chrome);
    panel.close();
    await detached;
  } finally {
    panel.terminate();
  }
});
