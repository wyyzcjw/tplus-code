import { useEffect, useRef, useState, type ReactNode, type MouseEvent } from "react";
import { T, useGT } from "gt-react";
import { ChromeInspector, type ChromeAnnotationProps } from "./ChromeInspector";
import { ArrowLeft, ArrowRight, RotateCw, MousePointerClick, Monitor, Unplug } from "lucide-react";
import type { DesktopPreviewBridge } from "@t3tools/contracts/ipc";
import { Button } from "~/components/ui/button";
import { writeTextToClipboard } from "~/hooks/useCopyToClipboard";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { useThreadShell } from "~/state/entities";
import { useEnvironmentSettings } from "~/hooks/useSettings";
import { browserSurfaceElementId } from "~/browser/browserSurfaceStore";
import guestSource from "./guest.js?raw";
import { usePlusFlag } from "../usePlusFlag";

const CHROME_NAME = "Google Chrome";

type Pair = NonNullable<DesktopPreviewBridge["pairChrome"]>;

interface ChromeProps extends ChromeAnnotationProps {
  children: ReactNode;
  pair: Pair;
  guestId: string | null;
  threadRef: ScopedThreadRef;
}

export function ChromeTab(props: ChromeProps) {
  const enabled = usePlusFlag(props.threadRef.environmentId, "plus.workspace.chromeTab");
  if (!enabled) return props.children;
  return <ChromeLauncher {...props} />;
}

function ChromeLauncher({ children, pair, guestId, threadRef, ...annotation }: ChromeProps) {
  const thread = useThreadShell(threadRef);
  const settings = useEnvironmentSettings(threadRef.environmentId);
  const guest =
    thread && resolveProjectSettings(settings, thread.projectId).settings.enableAgentBrowserAccess
      ? guestId
      : null;
  const [attempt, setAttempt] = useState(0);
  if (attempt)
    return (
      <ChromeSession
        key={attempt + ":" + guest}
        guestId={guest}
        {...annotation}
        pair={pair}
        onRetry={() => setAttempt(attempt + 1)}
        onClose={() => setAttempt(0)}
      />
    );
  return (
    <div className="flex h-full flex-col">
      <div className="flex justify-center px-3 pt-4">
        <Button size="sm" variant="outline" onClick={() => setAttempt(1)}>
          <Monitor />
          <T>Connect to Chrome</T>
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
    </div>
  );
}

export function ChromeExtensionButton() {
  const [failed, setFailed] = useState(false);
  const reveal = async () => {
    try {
      await window.desktopBridge?.preview.showChromeExtension?.();
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };
  return (
    <Button size="sm" variant="outline" onClick={reveal}>
      {failed ? <T>Try again</T> : <T>Show extension in Finder</T>}
    </Button>
  );
}

function ChromeSession({
  guestId,
  pair,
  onClose,
  onRetry,
  ...annotation
}: ChromeAnnotationProps & {
  guestId: string | null;
  pair: Pair;
  onClose: () => void;
  onRetry: () => void;
}) {
  const gt = useGT();
  const connection = useRef<WebSocket | null>(null);
  const lastHover = useRef(0);
  const keyboard = useRef<HTMLTextAreaElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState<boolean | null>(null);
  const [live, setLive] = useState(false);
  const [supportsDom, setSupportsDom] = useState(false);
  const [picking, setPicking] = useState(false);
  const [ended, setEnded] = useState(false);
  const [access, setAccess] = useState<"off" | "starting" | "on" | "failed">("off");

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The local socket owns exactly one visible pairing attempt.
  useEffect(() => {
    let disposed = false;
    let first = true;
    const start = async () => {
      const session = await pair();
      const socket = new WebSocket("ws://127.0.0.1:" + session.port);
      socket.onopen = () => {
        socket.send(session.viewer);
        if (disposed) socket.close();
      };
      if (disposed) return;
      connection.current = socket;
      socket.onclose = () => {
        if (!disposed) setEnded(true);
      };
      socket.onmessage = async (event) => {
        if (disposed || typeof event.data !== "string") return;
        if (event.data === "ready") {
          setCode(session.code);
          return;
        }
        if (event.data === "dom:ready") {
          setSupportsDom(true);
          return;
        }
        if (event.data.startsWith("inspect:")) return;
        if (event.data === "granted") {
          setAccess("on");
          return;
        }
        if (event.data === "revoked") {
          setAccess((previous) => (previous === "starting" ? "failed" : "off"));
          return;
        }
        if (guestId && event.data.startsWith("grant:")) {
          const guest = document
            .getElementById(browserSurfaceElementId(guestId))
            ?.querySelector("webview");
          const script = `(${guestSource})(${session.port},${JSON.stringify(event.data.slice(6))})`;
          try {
            if ((await guest?.executeJavaScript(script)) === true) return;
          } catch {
            // The blank guest may have navigated or been destroyed during authorization.
          }
          if (socket.readyState === WebSocket.OPEN) socket.send("revoke");
          return;
        }
        if (image.current) image.current.src = "data:image/jpeg;base64," + event.data;
        if (first) {
          first = false;
          setLive(true);
          setCode("");
        }
      };
    };
    void start().catch(() => {
      if (!disposed) setEnded(true);
    });
    return () => {
      disposed = true;
      if (connection.current?.readyState === WebSocket.OPEN) connection.current.close();
      connection.current = null;
    };
  }, [pair, guestId]);
  const send = (event: object) => {
    if (live && connection.current?.readyState === WebSocket.OPEN)
      connection.current.send(JSON.stringify(event));
  };
  const point = (event: MouseEvent<HTMLImageElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
  };
  return (
    <div
      data-plus-chrome-session
      className="@container absolute inset-0 z-10 flex flex-col bg-background"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-sm">
        <span className="flex items-center gap-2 font-medium">
          <span
            className={
              live && !ended
                ? "size-2 rounded-full bg-success"
                : "size-2 rounded-full bg-muted-foreground"
            }
          />
          {CHROME_NAME}
        </span>
        {guestId && live && !ended ? (
          <Button
            size="sm"
            variant="outline"
            className="order-last max-w-full @lg:order-none"
            onClick={() => {
              if (access === "on" || access === "starting") connection.current?.send("revoke");
              else {
                setAccess("starting");
                connection.current?.send("grant");
              }
            }}
          >
            <span className="truncate">
              {access === "off" ? (
                <T>Share with agents and preview viewers</T>
              ) : access === "failed" ? (
                <T>Try again</T>
              ) : (
                <T>Stop sharing with agents and viewers</T>
              )}
            </span>
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" className="ms-auto @lg:ms-0" onClick={onClose}>
          {live && !ended ? (
            <>
              <Unplug />
              <T>Disconnect</T>
            </>
          ) : (
            <T>Close</T>
          )}
        </Button>
      </div>
      {ended ? (
        <div className="m-auto flex flex-col items-center gap-4 p-5 text-sm">
          <T>Chrome disconnected or the pairing code expired.</T>
          <Button size="sm" onClick={onRetry}>
            <T>Try again</T>
          </Button>
        </div>
      ) : (
        <>
          {live && supportsDom ? (
            <div className="flex items-center gap-1 border-b px-2 py-1">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={gt`Back`}
                disabled={picking}
                onClick={() => send({ type: "back" })}
              >
                <ArrowLeft />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={gt`Forward`}
                disabled={picking}
                onClick={() => send({ type: "forward" })}
              >
                <ArrowRight />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={gt`Reload`}
                disabled={picking}
                onClick={() => send({ type: "reload" })}
              >
                <RotateCw />
              </Button>
              <div className="ms-auto">
                <Button
                  size="sm"
                  variant={picking ? "secondary" : "ghost"}
                  aria-pressed={picking}
                  onClick={() => setPicking(!picking)}
                >
                  <MousePointerClick />
                  {picking ? gt`Cancel annotation` : gt`Annotate preview`}
                </Button>
              </div>
            </div>
          ) : null}
          {!live ? (
            <div className="scrollbar-gutter-both overflow-auto p-5">
              <div className="mx-auto flex max-w-sm flex-col items-start gap-4 text-sm">
                <h3 className="font-medium">
                  <T>Connect to Chrome</T>
                </h3>
                <p className="text-muted-foreground">
                  <T>
                    In chrome://extensions, enable Developer mode and load the unpacked TPlus Chrome
                    folder.
                  </T>
                </p>
                <ChromeExtensionButton />
                <p className="text-muted-foreground">
                  <T>
                    Open the extension on the tab you want to share. Paste this code within two
                    minutes and confirm.
                  </T>
                </p>
                <Button
                  size="sm"
                  disabled={!code}
                  onClick={async () =>
                    setCopied(await writeTextToClipboard(code).catch(() => false))
                  }
                >
                  {copied ? (
                    <T>Copied</T>
                  ) : copied === false ? (
                    <T>Try again</T>
                  ) : (
                    <T>Copy pairing code</T>
                  )}
                </Button>
              </div>
            </div>
          ) : null}
          <div
            className={
              live
                ? "relative flex min-h-0 flex-1 items-center justify-center bg-muted/30"
                : "hidden"
            }
          >
            {picking ? (
              <ChromeInspector
                {...annotation}
                image={image}
                connection={connection}
                onClose={() => setPicking(false)}
              />
            ) : null}
            <img
              ref={image}
              alt={gt`Shared Chrome tab`}
              draggable={false}
              className="h-auto max-h-full w-auto max-w-full shrink-0 cursor-pointer"
              onMouseMove={(event) => {
                const now = performance.now();
                if (now - lastHover.current < 40) return;
                lastHover.current = now;
                send({ type: "hover", ...point(event) });
              }}
              onClick={(event) => {
                keyboard.current?.focus({ preventScroll: true });
                send({ type: "click", ...point(event) });
              }}
              onWheel={(event) =>
                send({ type: "wheel", ...point(event), deltaX: event.deltaX, deltaY: event.deltaY })
              }
            />
            <textarea
              ref={keyboard}
              disabled={picking}
              aria-label={gt`Shared Chrome tab`}
              className="pointer-events-none absolute size-px opacity-0"
              autoComplete="off"
              spellCheck={false}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (
                  event.nativeEvent.isComposing ||
                  event.key.length === 1 ||
                  event.metaKey ||
                  event.ctrlKey
                )
                  return;
                if (event.key === "Tab" && event.shiftKey) return;
                event.preventDefault();
                send({ type: "key", key: event.key });
              }}
              onInput={(event) => {
                if ((event.nativeEvent as InputEvent).isComposing) return;
                const field = event.currentTarget;
                send({ type: "text", text: field.value.slice(0, 4096) });
                field.value = "";
              }}
            />
          </div>
        </>
      )}
    </div>
  );
}
