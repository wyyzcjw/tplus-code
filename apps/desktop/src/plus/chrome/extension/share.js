// The socket never accepts a CDP method, script, target, URL, or page query.
import { inspectPage, readReactSource } from "./dom.js";
let current;

async function inspect(session, request) {
  if (current !== session || session.stopping) return null;
  try {
    const [frame] = await chrome.scripting.executeScript({
      target: session.target,
      world: "ISOLATED",
      func: inspectPage,
      args: [request, session.origin],
    });
    const result = frame?.result ?? null;
    if (
      request.type === "inspect" &&
      request.pick &&
      result &&
      (!result.component || !result.source)
    ) {
      const [metadata] = await chrome.scripting
        .executeScript({
          target: { ...session.target, documentIds: [frame.documentId] },
          world: "MAIN",
          func: readReactSource,
          args: [session.origin, result.selector],
        })
        .catch(() => []);
      const { component, source } = metadata?.result ?? {};
      if (typeof component === "string" && /^[a-zA-Z_$][\w.$-]{0,119}$/.test(component))
        result.component ??= component;
      const match =
        typeof source === "string" &&
        source.match(/^([\w./-]{1,500}\.[jt]sx?):(\d{1,8}):(\d{1,8})$/);
      if (match)
        result.source ??= {
          fileName: match[1],
          lineNumber: Number(match[2]),
          columnNumber: Number(match[3]) || null,
          functionName: result.component,
        };
    }
    return result;
  } catch {
    return null;
  }
}

function scheduleTree(session) {
  if (!session.watch || session.timer || session.stopping) return;
  session.timer = setTimeout(async () => {
    const watch = session.watch;
    const nodes = await inspect(session, { type: "snapshot" });
    session.timer = null;
    if (!watch || session.stopping || session.socket.readyState !== WebSocket.OPEN) return;
    if (watch !== session.watch) return scheduleTree(session);
    const next = JSON.stringify(nodes ?? []);
    if (next !== session.previous) {
      session.previous = next;
      session.socket.send("tree:" + watch + ":" + next);
    }
  }, 180);
}

async function route(session, data) {
  if (data.startsWith("watch:")) {
    session.watch = data.slice(6);
    session.previous = null;
    clearTimeout(session.timer);
    session.timer = null;
    if (session.watch) scheduleTree(session);
    else await inspect(session, { type: "release" });
    return;
  }
  if (session.stopping) return;
  const event = JSON.parse(data);
  if (event.watch && event.watch !== session.watch) return;
  if (event.type === "inspect") {
    const result = await inspect(session, event);
    if (!session.stopping)
      session.socket.send("inspect:" + JSON.stringify({ id: event.id, result }));
    return;
  }
  if (event.type === "node") {
    if (!session.watch || event.watch !== session.watch) return;
    const result = await inspect(session, event);
    if (!result || event.watch !== session.watch) return;
    if (event.action === "type" && result === true) {
      await input(session, { type: "text", text: event.text });
    } else if (["click", "hover"].includes(event.action)) {
      await pointer(session, event.action, result);
    }
    return;
  }
  if (["back", "forward", "reload"].includes(event.type)) {
    const action = { back: "goBack", forward: "goForward", reload: "reload" }[event.type];
    await chrome.tabs[action](session.target.tabId).catch(() => {});
    return;
  }
  await input(session, event);
}

async function stop(session) {
  if (!session || current !== session || session.stopping) return;
  if (session.attached) void inspect(session, { type: "release" });
  session.stopping = true;
  clearTimeout(session.timer);
  session.socket.close();
  session.finish(false);
  if (session.attached) await chrome.debugger.detach(session.target).catch(() => {});
  await chrome.action.setBadgeText({ text: "" });
  current = undefined;
}
function send(session, method, params) {
  if (current !== session || session.stopping) throw new Error("Disconnected");
  return chrome.debugger.sendCommand(session.target, method, params);
}
async function pointer(session, type, point) {
  if (type === "hover") {
    await send(session, "Input.dispatchMouseEvent", { ...point, type: "mouseMoved" });
    return;
  }
  const click = { ...point, button: "left", clickCount: 1 };
  await send(session, "Input.dispatchMouseEvent", { ...click, type: "mousePressed" });
  await send(session, "Input.dispatchMouseEvent", { ...click, type: "mouseReleased" });
}
async function input(session, event) {
  if (event.type === "text" && typeof event.text === "string" && event.text.length <= 4096) {
    await send(session, "Input.insertText", { text: event.text });
  } else if (event.type === "key") {
    const keys = new Map([
      ["Enter", 13],
      ["Tab", 9],
      ["Backspace", 8],
      ["Delete", 46],
      ["Escape", 27],
      ["ArrowUp", 38],
      ["ArrowDown", 40],
      ["ArrowLeft", 37],
      ["ArrowRight", 39],
    ]);
    const code = keys.get(event.key);
    if (!code) return;
    const key = { key: event.key, code: event.key, windowsVirtualKeyCode: code };
    await send(session, "Input.dispatchKeyEvent", {
      ...key,
      type: "keyDown",
      text: code === 13 ? "\r" : "",
    });
    await send(session, "Input.dispatchKeyEvent", { ...key, type: "keyUp" });
  } else if (
    session.size &&
    [event.x, event.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
  ) {
    const point = { x: event.x * session.size.width, y: event.y * session.size.height };
    if (event.type === "hover" || event.type === "click") {
      await pointer(session, event.type, point);
    } else if (
      event.type === "wheel" &&
      Number.isFinite(event.deltaY) &&
      Number.isFinite(event.deltaX)
    ) {
      await send(session, "Input.dispatchMouseEvent", {
        ...point,
        type: "mouseWheel",
        deltaX: event.deltaX,
        deltaY: event.deltaY,
      });
    }
  }
}
chrome.debugger.onEvent.addListener((source, method, params) => {
  const session = current;
  if (
    !session ||
    session.stopping ||
    source.tabId !== session.target.tabId ||
    method !== "Page.screencastFrame"
  )
    return;
  scheduleTree(session);
  const { deviceWidth, deviceHeight, pageScaleFactor } = params.metadata;
  session.size = { width: deviceWidth / pageScaleFactor, height: deviceHeight / pageScaleFactor };
  if (session.socket.readyState === WebSocket.OPEN && session.socket.bufferedAmount < 1024 * 1024)
    session.socket.send(params.data);
  void send(session, "Page.screencastFrameAck", { sessionId: params.sessionId }).catch(() =>
    stop(session),
  );
});
chrome.debugger.onDetach.addListener((source) => {
  if (current && source.tabId === current.target.tabId) void stop(current);
});
async function share({ tabId, origin, code }) {
  if (current || !/^\d{1,5}\.[a-f0-9-]{36}\.[a-f0-9-]{36}$/.test(code)) return false;
  const [port, key, proof] = code.split(".");
  const socket = new WebSocket("ws://127.0.0.1:" + port);
  return new Promise((resolve) => {
    const timeout = setTimeout(() => void stop(session), 8000);
    const session = {
      socket,
      target: { tabId },
      origin,
      finish(ok) {
        clearTimeout(timeout);
        resolve(ok);
      },
    };
    current = session;
    socket.onclose = () => void stop(session);
    socket.onopen = () => socket.send(key);
    socket.onmessage = async (event) => {
      if (event.data !== proof) return stop(session);
      socket.onmessage = null;
      try {
        const tab = await chrome.tabs.get(tabId);
        if (
          !tab.active ||
          tab.incognito ||
          !/^https?:\/\//.test(tab.url) ||
          new URL(tab.url).origin !== origin ||
          current !== session ||
          session.stopping
        )
          return stop(session);
        await chrome.debugger.attach(session.target, "1.3");
        if (session.stopping || current !== session)
          return chrome.debugger.detach(session.target).catch(() => {});
        session.attached = true;
        await chrome.action.setBadgeText({ text: "ON" });
        let queue = Promise.resolve();
        socket.onmessage = (message) => {
          // Invalidate queued input immediately, even during a pending hit test.
          if (message.data.startsWith("watch:")) {
            void route(session, message.data).catch(() => stop(session));
            return;
          }
          queue = queue.then(() => route(session, message.data)).catch(() => stop(session));
        };
        socket.send("dom:ready");
        await send(session, "Page.startScreencast", {
          format: "jpeg",
          quality: 82,
          maxWidth: 1600,
          maxHeight: 1200,
        });
        session.finish(true);
      } catch {
        await stop(session);
      }
    };
  });
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.url !== chrome.runtime.getURL("popup.html")) return;
  if (message.type === "status") respond(Boolean(current));
  else {
    const action = message.type === "stop" ? stop(current).then(() => true) : share(message);
    void action.then(respond, () => respond(false));
    return true;
  }
});
