import type { TimelineMotionState } from "./timelineMotion";
import {
  maxRevealDescentPxPerSec,
  REVEAL_FADE_CHARS,
  resolveRevealSpeed,
} from "./streamReveal.logic";

const HIGHLIGHT_NAMES = [
  "tplus-reveal-wait",
  "tplus-reveal-fade-1",
  "tplus-reveal-fade-2",
  "tplus-reveal-fade-3",
] as const;

const LINE_MARGIN_PX = 6;
const TRACKED_REPLIES = 3;

interface RevealEntry {
  body: HTMLElement;
  textNodes: ReadonlyArray<{ readonly node: Text; readonly start: number }>;
  total: number;
  written: number;
  speed: number;
  targetSpeed: number;
  receivedAt: number | null;
  finished: boolean;
  bottom: number;
  lineDuration: number;
  pause: number;
}

function collectTextNodes(body: HTMLElement) {
  const textNodes: Array<{ node: Text; start: number }> = [];
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  let total = 0;
  for (let current = walker.nextNode(); current; current = walker.nextNode()) {
    if (!(current instanceof Text) || current.data.length === 0) continue;
    textNodes.push({ node: current, start: total });
    total += current.data.length;
  }
  return { textNodes, total };
}

/**
 * Reveals already laid-out streamed markdown using CSS Custom Highlights so text never
 * reflows and React never re-renders while characters appear.
 */
export function createStreamReveal(scroller: HTMLElement) {
  const entries = new Map<string, RevealEntry>();
  const highlights =
    typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined"
      ? HIGHLIGHT_NAMES.map(() => new Highlight())
      : null;
  let frameId = 0;
  let lastFrameAt = 0;

  const release = (entry: RevealEntry) => {
    if (!entry.body.hasAttribute("data-plus-reveal")) return;
    entry.body.removeAttribute("data-plus-reveal");
    entry.body.style.maxHeight = "";
    // Preserve the full exposed height so a later chunk on the same message never collapses it.
    entry.bottom = Math.max(entry.bottom, Math.ceil(entry.body.scrollHeight));
  };

  const resolvePoint = (entry: RevealEntry, position: number): readonly [Text, number] | null => {
    const { textNodes } = entry;
    if (textNodes.length === 0) return null;
    let low = 0;
    let high = textNodes.length - 1;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (textNodes[mid]!.start <= position) low = mid;
      else high = mid - 1;
    }
    const found = textNodes[low];
    if (!found?.node.isConnected) return null;
    const offset = Math.max(0, position - found.start);
    return [found.node, Math.min(found.node.data.length, offset)];
  };

  const buildRange = (entry: RevealEntry, from: number, to: number) => {
    const start = resolvePoint(entry, Math.max(0, from));
    const end = resolvePoint(entry, Math.min(entry.total, to));
    if (!start || !end) return null;
    const range = new Range();
    range.setStart(...start);
    range.setEnd(...end);
    return range;
  };

  const measureCursorRect = (entry: RevealEntry, cursor: number): DOMRect | null => {
    const start = Math.min(cursor, entry.total - 1);
    const range = buildRange(entry, start, start + 1);
    const rect = range?.getBoundingClientRect();
    if (rect && rect.height > 0) return rect;
    // Before any height is measured, skip leading collapsed whitespace so maxHeight never hits 0px.
    if (entry.bottom > 0) return null;
    const limit = Math.min(entry.total, start + 32);
    for (let position = start + 1; position < limit; position++) {
      const candidate = buildRange(entry, position, position + 1)?.getBoundingClientRect();
      if (candidate && candidate.height > 0) return candidate;
    }
    return null;
  };

  const paintEntry = (entry: RevealEntry) => {
    const cursor = Math.floor(entry.written);
    const step = REVEAL_FADE_CHARS / 3;
    const bands = [
      [cursor, entry.total],
      [cursor - step, cursor],
      [cursor - 2 * step, cursor - step],
      [cursor - 3 * step, cursor - 2 * step],
    ] as const;
    bands.forEach(([from, to], index) => {
      if (to <= 0 || from >= entry.total) return;
      const range = buildRange(entry, from, to);
      if (range) highlights![index]!.add(range);
    });
    const rect = entry.total > 0 ? measureCursorRect(entry, cursor) : null;
    if (rect && rect.height > 0) {
      const bottom = rect.bottom - entry.body.getBoundingClientRect().top + LINE_MARGIN_PX;
      const descent = Math.ceil(bottom) - entry.bottom;
      if (descent > 0) {
        const speed = maxRevealDescentPxPerSec({
          remainingHeight: entry.body.scrollHeight - entry.bottom,
          finished: entry.finished,
        });
        entry.pause = Math.max(0, entry.lineDuration);
        entry.lineDuration = entry.pause + (entry.bottom > 0 ? descent / speed : 0);
        entry.bottom += descent;
      }
    }
    if (cursor >= entry.total) {
      if (entry.body.style.maxHeight !== "") entry.body.style.maxHeight = "";
      entry.bottom = Math.max(entry.bottom, Math.ceil(entry.body.scrollHeight));
    } else if (entry.bottom > 0) {
      const maxHeight = `${entry.bottom}px`;
      if (entry.body.style.maxHeight !== maxHeight) entry.body.style.maxHeight = maxHeight;
    }
  };

  const paintAll = () => {
    for (const highlight of highlights!) highlight.clear();
    let remaining = false;
    for (const entry of entries.values()) {
      if (entry.written >= entry.total + REVEAL_FADE_CHARS) {
        release(entry);
      } else {
        remaining = true;
        if (!entry.body.hasAttribute("data-plus-reveal")) {
          entry.body.dataset.plusReveal = "";
        }
        paintEntry(entry);
      }
    }
    if (remaining) {
      HIGHLIGHT_NAMES.forEach((name, index) => CSS.highlights.set(name, highlights![index]!));
    } else {
      for (const name of HIGHLIGHT_NAMES) CSS.highlights.delete(name);
    }
    scroller.toggleAttribute("data-plus-streaming-reveal", remaining);
    return remaining;
  };

  const tick = (now: number) => {
    const dt = Math.min(0.1, Math.max(0, now - lastFrameAt) / 1_000);
    lastFrameAt = now;
    for (const entry of entries.values()) {
      if (entry.written >= entry.total + REVEAL_FADE_CHARS) continue;
      entry.speed += (entry.targetSpeed - entry.speed) * (1 - Math.exp(-dt / 0.12));
      entry.pause -= dt;
      entry.lineDuration -= dt;
      if (entry.pause <= 0 || entry.written >= entry.total) {
        entry.written += entry.speed * dt;
      }
    }
    frameId = paintAll() ? requestAnimationFrame(tick) : 0;
  };

  const showAll = () => {
    cancelAnimationFrame(frameId);
    frameId = 0;
    for (const entry of entries.values()) {
      entry.written = entry.total + REVEAL_FADE_CHARS;
      release(entry);
    }
    if (typeof CSS !== "undefined" && "highlights" in CSS) {
      for (const name of HIGHLIGHT_NAMES) CSS.highlights.delete(name);
    }
    scroller.removeAttribute("data-plus-streaming-reveal");
  };

  const track = (state: TimelineMotionState) => {
    if (!highlights) return;
    if (!state.animate || document.hidden) {
      if (frameId !== 0) showAll();
      if (!state.animate) return;
    }
    const now = performance.now();
    const rows = [...scroller.querySelectorAll<HTMLElement>('[data-message-role="assistant"]')]
      .map((row) => ({
        id: row.dataset.timelineRowId,
        body: row.querySelector<HTMLElement>(".chat-markdown"),
      }))
      .slice(-TRACKED_REPLIES);
    let changed = false;
    const seen = new Set<string>();
    for (const { id, body } of rows) {
      if (id === undefined || !body) continue;
      seen.add(id);
      const existing = entries.get(id);
      const { textNodes, total } = collectTextNodes(body);
      const finished = !body.hasAttribute("data-streaming");
      if (!existing) {
        const shouldHide = state.arrivals.has(id) && !document.hidden;
        const speed = resolveRevealSpeed({
          remainingChars: total,
          intervalMs: null,
          finished,
        });
        entries.set(id, {
          body,
          textNodes,
          total,
          written: shouldHide ? 0 : total + REVEAL_FADE_CHARS,
          speed,
          targetSpeed: speed,
          receivedAt: now,
          finished,
          bottom: 0,
          lineDuration: 0,
          pause: 0,
        });
        changed = true;
        continue;
      }
      const bodyChanged = existing.body !== body;
      if (bodyChanged) {
        release(existing);
        existing.body = body;
        existing.bottom = 0;
      }
      const grew = total > existing.total;
      const finishedChanged = finished !== existing.finished;
      const textNodesChanged =
        textNodes.length !== existing.textNodes.length ||
        textNodes.some((item, index) => item.node !== existing.textNodes[index]?.node);
      if (grew || finishedChanged) {
        if (grew) existing.written = Math.min(existing.written, existing.total);
        existing.targetSpeed = resolveRevealSpeed({
          remainingChars: total - existing.written,
          intervalMs: existing.receivedAt === null ? null : now - existing.receivedAt,
          finished,
        });
        if (grew) existing.receivedAt = now;
        existing.finished = finished;
      }
      existing.textNodes = textNodes;
      existing.total = total;
      if (document.hidden) existing.written = total + REVEAL_FADE_CHARS;
      if (bodyChanged || grew || finishedChanged || textNodesChanged) changed = true;
    }
    for (const [id, entry] of entries) {
      if (seen.has(id)) continue;
      release(entry);
      entries.delete(id);
      changed = true;
    }
    if (!changed || !paintAll() || frameId !== 0) return;
    lastFrameAt = now;
    frameId = requestAnimationFrame(tick);
  };

  const handleVisibilityChange = () => {
    if (document.hidden) showAll();
  };
  document.addEventListener("visibilitychange", handleVisibilityChange);

  return {
    isActive: () => frameId !== 0,
    track,
    forget: () => {
      showAll();
      entries.clear();
    },
    isOwnMutation: ({ type, target }: MutationRecord) =>
      type === "attributes" && target instanceof HTMLElement && target.matches(".chat-markdown"),
    stop: () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      showAll();
    },
  };
}
