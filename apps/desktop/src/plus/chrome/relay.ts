// oxlint-disable effecttsgo/global-timers -- WebSocket handshakes outlive the IPC call and are cancelled by synchronous close events.
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as NodeWS from "@effect/platform-node/NodeWS";

// Each half knows a different capability. The extension also checks the desktop's
// proof before attaching, in case an expired pairing port has been reused.
export function startChromeRelay() {
  const viewer = SecureRandom.uuidV4Unsafe();
  const share = SecureRandom.uuidV4Unsafe();
  const proof = SecureRandom.uuidV4Unsafe();
  return new Promise<{ port: number; viewer: string; code: string }>((resolve, reject) => {
    const server = new NodeWS.WebSocketServer({
      host: "127.0.0.1",
      port: 0,
      maxPayload: 4 * 1024 * 1024,
      perMessageDeflate: false,
    });
    let panel: NodeWS.WebSocket | undefined;
    let chrome: NodeWS.WebSocket | undefined;
    let guest: NodeWS.WebSocket | undefined;
    let grant: string | undefined;
    let supportsDom = false;
    let watch: string | undefined;
    const unwatch = () => {
      if (watch && chrome?.readyState === NodeWS.WebSocket.OPEN) chrome.send("watch:");
      watch = undefined;
    };
    let grantTimer: ReturnType<typeof setTimeout> | undefined;
    let frame: Buffer | undefined;
    let closed = false;
    const stop = () => {
      if (closed) return;
      closed = true;
      clearTimeout(deadline);
      clearTimeout(grantTimer);
      for (const socket of server.clients) socket.terminate();
      server.close();
    };
    const deadline = setTimeout(stop, 120_000);
    server.on("error", (error: Error) => {
      stop();
      reject(error);
    });
    server.once("listening", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        stop();
        reject(new Error("No loopback port"));
        return;
      }
      const { port } = address;
      resolve({ port, viewer, code: [port, share, proof].join(".") });
    });
    server.on(
      "connection",
      (socket: NodeWS.WebSocket, request: { headers: { origin?: string } }) => {
        socket.on("error", () => socket.terminate());
        if (closed || server.clients.size > 8) return socket.terminate();
        const timer = setTimeout(() => socket.terminate(), 5000);
        socket.once("close", () => {
          clearTimeout(timer);
          if (socket === panel || socket === chrome) stop();
          if (socket === guest) {
            guest = undefined;
            unwatch();
            if (!closed) panel?.send("revoked");
          }
        });
        socket.once("message", (bytes: Buffer) => {
          clearTimeout(timer);
          if (bytes.length > 64) return socket.terminate();
          const key = bytes.toString();
          if (!panel && key === viewer) {
            panel = socket;
            socket.send("ready");
          } else if (
            panel &&
            !chrome &&
            key === share &&
            /^chrome-extension:\/\/[a-p]{32}$/.test(request.headers.origin ?? "")
          ) {
            chrome = socket;
            clearTimeout(deadline);
            socket.send(proof);
          } else if (
            chrome &&
            !guest &&
            grant &&
            key === grant &&
            request.headers.origin === "null"
          ) {
            clearTimeout(grantTimer);
            guest = socket;
            grant = undefined;
            if (frame) guest.send(frame, { binary: false });
            if (supportsDom) {
              watch = SecureRandom.uuidV4Unsafe();
              chrome.send("watch:" + watch);
            }
            panel?.send("granted");
          } else {
            socket.terminate();
            return;
          }
          socket.on("message", (data: Buffer) => {
            if (closed) return;
            if (socket === chrome) {
              if (data.toString("ascii", 0, 4) !== "/9j/") {
                const message = data.toString();
                if (message === "dom:ready") supportsDom = true;
                if (
                  message === "dom:ready" ||
                  (message.startsWith("inspect:") && data.length < 32768)
                ) {
                  panel?.send(message);
                } else if (
                  watch &&
                  message.startsWith("tree:" + watch + ":") &&
                  data.length < 512000
                ) {
                  guest?.send("tree:" + message.slice(6 + watch.length));
                }
                return;
              }
              frame = data;
              for (const viewerSocket of [panel, guest]) {
                if (viewerSocket?.readyState !== NodeWS.WebSocket.OPEN) continue;
                if (viewerSocket.bufferedAmount > 4 * 1024 * 1024) return stop();
                viewerSocket.send(data, { binary: false });
              }
              return;
            }
            if (socket !== panel && socket !== guest) return;
            if (data.length > 16384 || chrome?.readyState !== NodeWS.WebSocket.OPEN) return;
            if (socket === panel && data.toString() === "grant") {
              if (!guest && !grant) {
                grant = SecureRandom.uuidV4Unsafe();
                grantTimer = setTimeout(() => {
                  grant = undefined;
                  panel?.send("revoked");
                }, 5000);
                panel.send("grant:" + grant);
              }
              return;
            }
            if (socket === panel && data.toString() === "revoke") {
              clearTimeout(grantTimer);
              grant = undefined;
              unwatch();
              guest?.terminate();
              guest = undefined;
              panel.send("revoked");
              return;
            }
            if (chrome.bufferedAmount > 65536) return stop();
            const raw = data.toString();
            if (!raw.startsWith("{")) return;
            if (socket === guest) {
              try {
                const event = JSON.parse(raw);
                if (!["click", "wheel", "text", "key", "hover", "node"].includes(event?.type))
                  return;
                if (watch) {
                  chrome.send(JSON.stringify({ ...event, watch }));
                  return;
                }
                if (event.type === "node") return;
              } catch {
                return;
              }
            }
            chrome.send(data, { binary: false });
          });
        });
      },
    );
  });
}
