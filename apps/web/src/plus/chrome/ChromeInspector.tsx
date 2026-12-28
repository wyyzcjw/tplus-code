import {
  useEffect,
  useRef,
  useState,
  type RefObject,
  type MouseEvent,
  type WheelEvent,
} from "react";
import { observeResize } from "~/lib/observeResize";
import * as Schema from "effect/Schema";
import {
  ChromeTabElementSchema,
  type PreviewAnnotationSubmissionResult,
  type PreviewAnnotationScreenshot,
} from "@t3tools/contracts/ipc";
import { COMPOSER_CONTEXT_PREVIEW_COMMENT_MAX_CHARS } from "@t3tools/contracts/composerContext";
import { T, useGT } from "gt-react";
import { Copy, Check } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Textarea } from "~/components/ui/textarea";
import { randomUUID } from "~/lib/utils";
import { writeTextToClipboard } from "~/hooks/useCopyToClipboard";
import {
  elementContextToPreviewAnnotation,
  normalizeElementContextSelection,
} from "~/lib/elementContext";

const formatLabel = "HTML · CSS";
type ElementInfo = typeof ChromeTabElementSchema.Type;
const decode = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({ id: Schema.String, result: Schema.NullOr(ChromeTabElementSchema) }),
  ),
);

export interface ChromeAnnotationProps {
  onAnnotation: (result: PreviewAnnotationSubmissionResult) => Promise<void>;
  canSend: boolean;
}

function crop(image: HTMLImageElement, info: ElementInfo): PreviewAnnotationScreenshot | null {
  if (!info.allowCrop || !image.naturalWidth || !image.naturalHeight) return null;
  const { rect, width, height } = info;
  const x = Math.max(0, rect.x),
    y = Math.max(0, rect.y);
  const w = Math.min(rect.x + rect.width, width) - x,
    h = Math.min(rect.y + rect.height, height) - y;
  if (w <= 0 || h <= 0) return null;
  const sx = image.naturalWidth / width,
    sy = image.naturalHeight / height;
  const canvas = document.createElement("canvas");
  const scale = Math.min(sx, sy, 1024 / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(image, x * sx, y * sy, w * sx, h * sy, 0, 0, canvas.width, canvas.height);
  return {
    dataUrl: canvas.toDataURL(),
    width: canvas.width,
    height: canvas.height,
    cropRect: { x, y, width: w, height: h },
  };
}

export function ChromeInspector({
  connection,
  image,
  onClose,
  onAnnotation,
  canSend,
}: ChromeAnnotationProps & {
  connection: RefObject<WebSocket | null>;
  image: RefObject<HTMLImageElement | null>;
  onClose: () => void;
}) {
  const gt = useGT();
  const pending = useRef<{ id: string; pick: boolean } | null>(null);
  const timer = useRef<number | null>(null);
  const target = useRef<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [hover, setHover] = useState<ElementInfo | null>(null);
  const [selection, setSelection] = useState<{
    info: ElementInfo;
    screenshot: PreviewAnnotationScreenshot | null;
  } | null>(null);
  const [include, setInclude] = useState(false);
  const [comment, setComment] = useState("");
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Only a mounted picker can receive these asynchronous hit tests.
  useEffect(() => {
    const socket = connection.current;
    const receive = (event: MessageEvent) => {
      if (typeof event.data !== "string" || !event.data.startsWith("inspect:")) return;
      const response = decode(event.data.slice(8));
      if (response._tag === "None") return;
      const { id, result } = response.value;
      const request = pending.current;
      if (!request || request.id !== id) return;
      pending.current = null;
      setFailed(!result);
      setHover(result);
      if (result && request.pick)
        setSelection({
          info: result,
          screenshot: image.current ? crop(image.current, result) : null,
        });
    };
    socket?.addEventListener("message", receive);
    const stop =
      image.current &&
      observeResize(image.current, ([entry]) => {
        if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
      });
    return () => {
      stop?.();
      if (timer.current !== null) window.clearTimeout(timer.current);
      socket?.removeEventListener("message", receive);
    };
  }, [connection, image]);

  const inspect = (event: MouseEvent, pick: boolean, wheel?: WheelEvent) => {
    if (!image.current || pending.current?.pick) return;
    const box = image.current.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width,
      y = (event.clientY - box.top) / box.height;
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) {
      target.current = null;
      pending.current = null;
      setHover(null);
      return;
    }
    if (wheel && connection.current?.readyState === WebSocket.OPEN) {
      connection.current.send(
        JSON.stringify({ type: "wheel", x, y, deltaX: wheel.deltaX, deltaY: wheel.deltaY }),
      );
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = null;
      pending.current = null;
      setHover(null);
    }
    target.current = { x, y };
    const send = () => {
      timer.current = null;
      if (!target.current || connection.current?.readyState !== WebSocket.OPEN) return;
      const id = randomUUID();
      pending.current = { id, pick };
      connection.current.send(JSON.stringify({ type: "inspect", ...target.current, id, pick }));
    };
    if (pick) {
      if (timer.current !== null) window.clearTimeout(timer.current);
      send();
    } else if (timer.current === null) {
      timer.current = window.setTimeout(send, wheel ? 120 : 50);
    }
  };
  const submit = async (submission: "send" | "attach") => {
    if (!selection || busy) return;
    const { info, screenshot } = selection;
    const pickedAt = new Date().toISOString();
    const element = normalizeElementContextSelection({
      pageUrl: info.url,
      pageTitle: null,
      tagName: info.tag,
      selector: info.selector,
      htmlPreview: info.html,
      componentName: info.component,
      source: info.source,
      stack: [],
      styles: info.styles,
      pickedAt,
    });
    if (!element) return;
    const annotation = elementContextToPreviewAnnotation(element, randomUUID(), pickedAt);
    setBusy(true);
    try {
      await onAnnotation({
        submission,
        annotation: {
          ...annotation,
          comment: comment.trim(),
          elements: annotation.elements.map((target) => ({ ...target, rect: info.rect })),
          screenshot: include ? screenshot : null,
        },
      });
      onClose();
    } catch {
      setBusy(false);
      setFailed(true);
    }
  };
  return (
    <div
      className={
        selection ? "absolute inset-0 z-10 flex flex-col bg-background" : "absolute inset-0 z-10"
      }
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
    >
      {selection ? (
        <>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <strong className="truncate">{selection.info.component ?? selection.info.tag}</strong>
              <span className="font-mono text-xs text-muted-foreground">
                {Math.round(selection.info.rect.width)} × {Math.round(selection.info.rect.height)}
              </span>
            </div>
            <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-2">
              <code dir="ltr" className="min-w-0 flex-1 text-xs wrap-anywhere">
                {selection.info.selector}
              </code>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={gt`Copy selector`}
                onClick={async () =>
                  setCopied(await writeTextToClipboard(selection.info.selector).catch(() => false))
                }
              >
                {copied ? <Check /> : <Copy />}
              </Button>
            </div>
            {selection.info.source ? (
              <code className="text-xs wrap-anywhere">
                {selection.info.source.fileName}:{selection.info.source.lineNumber}
              </code>
            ) : null}
            <details>
              <summary className="cursor-pointer text-xs text-muted-foreground">
                {formatLabel}
              </summary>
              <pre dir="ltr" className="mt-2 text-xs whitespace-pre-wrap wrap-anywhere">
                {selection.info.html + "\n" + selection.info.styles.split("; ").join(";\n")}
              </pre>
            </details>
            {selection.screenshot ? (
              <div className="flex items-center gap-3">
                <img
                  className="max-h-20 max-w-1/2 rounded-md border object-contain"
                  alt={gt`Screenshot`}
                  src={selection.screenshot.dataUrl}
                />
                <label className="flex items-center gap-2 text-xs">
                  <Checkbox checked={include} onCheckedChange={setInclude} />
                  <T>Include screenshot</T>
                </label>
              </div>
            ) : null}
            <Textarea
              autoFocus
              size="sm"
              rows={3}
              maxLength={COMPOSER_CONTEXT_PREVIEW_COMMENT_MAX_CHARS}
              placeholder={gt`Add a comment…`}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t p-2">
            <Button size="sm" variant="ghost" disabled={busy} onClick={onClose}>
              <T>Cancel</T>
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void submit("attach")}
            >{gt`Attach to chat`}</Button>
            {canSend ? (
              <Button size="sm" disabled={busy} onClick={() => void submit("send")}>
                <T>Send now</T>
              </Button>
            ) : null}
          </div>
          {failed ? (
            <p role="alert">
              <T>Try again</T>
            </p>
          ) : null}
        </>
      ) : (
        <button
          type="button"
          autoFocus
          aria-label={gt`Annotate preview`}
          className="absolute inset-0 cursor-crosshair bg-transparent"
          onMouseMove={(event) => inspect(event, false)}
          onWheel={(event) => inspect(event, false, event)}
          onClick={(event) => inspect(event, true)}
          onMouseLeave={() => {
            if (!pending.current?.pick) {
              target.current = null;
              pending.current = null;
              setHover(null);
            }
          }}
        >
          {hover && size ? (
            <svg
              className="pointer-events-none absolute inset-0 m-auto"
              style={size}
              preserveAspectRatio="none"
              viewBox={`0 0 ${hover.width} ${hover.height}`}
            >
              <rect
                {...hover.rect}
                className="fill-primary/15 stroke-primary"
                vectorEffect="non-scaling-stroke"
                strokeWidth={2}
              />
            </svg>
          ) : null}
          <span className="pointer-events-none absolute inset-x-2 bottom-2 mx-auto w-fit max-w-full rounded-md border bg-popover px-2 py-1 font-mono text-xs text-popover-foreground shadow">
            {failed ? (
              <T>Cannot inspect this site. Reconnect on the page you want to inspect.</T>
            ) : hover ? (
              hover.tag +
              " · " +
              Math.round(hover.rect.width) +
              " × " +
              Math.round(hover.rect.height)
            ) : (
              gt`Annotate preview`
            )}
          </span>
        </button>
      )}
    </div>
  );
}
