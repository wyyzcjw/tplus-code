import { PROVIDER_SEND_TURN_MAX_IMAGE_BYTES } from "@t3tools/contracts/chatAttachment";
import { prepareImageForAttachment } from "../../lib/imageCompression";
import { readResizeImageAttachments } from "../../hooks/useResizeImageAttachments";
import {
  addQuotedImage,
  seedSideChatSelection,
  type SideChatDestination,
  type SideChatSelection,
} from "./sideChatSelection";
import { SideChatQuoteContext } from "./sideChatQuoteContext";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { sideThreadKindOf } from "@t3tools/client-runtime/side-thread";
import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { createContext, use } from "react";
import type { AssistantCitationSourceAnchor } from "../../lib/assistantTextSelection";

import { formatAssistantCitationForComposer } from "../../composer-logic";
import type { ComposerHandleRef } from "../../composerHandleContext";
import { type ComposerThreadTarget, useComposerDraftStore } from "../../composerDraftStore";
import { useStableCallback } from "../../hooks/useStableCallback";

import type { TerminalContextSelection } from "../../lib/terminalContext";
import type { ReviewCommentContext } from "../../reviewCommentContext";
import { type RightPanelSurface, useRightPanelStore } from "../../rightPanelStore";
import { readThreadShell, useQuietThreadShell } from "../../state/entities";
import type { useSideChat } from "../../components/chat/useSideChat";

function belongsToHost(
  candidate: ReturnType<typeof readThreadShell>,
  host: ScopedThreadRef | null,
) {
  return (
    host !== null &&
    candidate != null &&
    sideThreadKindOf(candidate) === "side-chat" &&
    candidate.lineage.parentThreadId === host.threadId &&
    candidate.archivedAt === null &&
    candidate.deletedAt === null
  );
}

/** File, diff, terminal, assistant text, and HTML selections cite into composer or side chat. */
export function useSideChatCitations(input: {
  readonly allowImages: boolean;
  readonly environmentId: EnvironmentId;
  readonly activeThreadRef: ScopedThreadRef | null;
  readonly composerRef: ComposerHandleRef;
  readonly composerDraftTarget: ComposerThreadTarget;
  readonly embedded: boolean;
  readonly sideChatParentId: ThreadId | null;
  readonly rightPanelOpen: boolean;
  readonly activeSurface: RightPanelSurface | null | undefined;
  readonly surfaces: ReadonlyArray<RightPanelSurface>;
  readonly sideChat: ReturnType<typeof useSideChat>;
  readonly sideChatDisabledReason: string | null;
  readonly onCiteAssistantImage?:
    | ((citation: AssistantCitation, sourceAnchor: AssistantCitationSourceAnchor) => boolean)
    | undefined;
}) {
  const { activeThreadRef, composerRef, environmentId, sideChat } = input;
  const parent = use(SideChatQuoteContext);
  const canStart = sideChat.available && input.sideChatDisabledReason === null;
  const activeTab =
    input.rightPanelOpen && input.activeSurface?.kind === "thread"
      ? scopeThreadRef(environmentId, input.activeSurface.threadId)
      : null;
  const activeShell = useQuietThreadShell(activeTab);
  const current = belongsToHost(activeShell, activeThreadRef) ? activeTab : null;
  // A file or diff occupies the active tab. Only reuse a background chat if it is unambiguous.
  const panelTarget = (() => {
    if (activeTab || !input.rightPanelOpen || !canStart) return current;
    let only: ScopedThreadRef | null = null;
    for (const surface of input.surfaces) {
      if (surface.kind !== "thread") continue;
      const ref = scopeThreadRef(environmentId, surface.threadId);
      if (!belongsToHost(readThreadShell(ref), activeThreadRef)) continue;
      if (only) return null;
      only = ref;
    }
    return only;
  })();
  const revealSideChat = (target: ScopedThreadRef) => {
    if (!activeThreadRef) return;
    useRightPanelStore.getState().openThread(activeThreadRef, target.threadId);
  };
  const start = useStableCallback(
    (citation: AssistantCitation) =>
      canStart && sideChat.openDraft(formatAssistantCitationForComposer(citation)),
  );
  // Only the host can fork. The source citation keeps its own thread and message ids.
  const sibling =
    input.embedded &&
    parent &&
    parent.host.environmentId === environmentId &&
    parent.host.threadId === input.sideChatParentId
      ? parent.start
      : undefined;
  const append = useStableCallback((citation: AssistantCitation) => {
    if (!canStart || !current || !belongsToHost(readThreadShell(current), activeThreadRef)) {
      return false;
    }
    const drafts = useComposerDraftStore.getState();
    const prompt = drafts.getComposerDraft(current)?.prompt ?? "";
    drafts.setPrompt(
      current,
      prompt +
        (prompt && !prompt.endsWith("\n") ? "\n" : "") +
        formatAssistantCitationForComposer(citation),
    );
    return true;
  });
  const citePanelSelection = (selection: SideChatSelection, destination: SideChatDestination) => {
    if (!canStart) return false;
    if (destination === "new") return sideChat.openWithSelection(selection);
    if (
      !panelTarget ||
      !activeThreadRef ||
      !belongsToHost(readThreadShell(panelTarget), activeThreadRef)
    ) {
      return false;
    }
    seedSideChatSelection(panelTarget, panelTarget.threadId, selection);
    revealSideChat(panelTarget);
    return true;
  };
  const citeFileExcerptToChat = useStableCallback((excerpt: ReviewCommentContext) => {
    useComposerDraftStore.getState().addReviewComment(input.composerDraftTarget, excerpt);
    composerRef.current?.focusAtEnd();
    return true;
  });
  const citeFileExcerptToSideChat = useStableCallback(
    (reviewComment: ReviewCommentContext, destination: SideChatDestination) =>
      citePanelSelection({ reviewComment }, destination),
  );
  const citeTerminalSelectionToSideChat = useStableCallback(
    (terminalContext: TerminalContextSelection, destination: SideChatDestination) =>
      citePanelSelection({ terminalContext }, destination),
  );
  const hasOpenSideChat = panelTarget !== null;
  return {
    citeAssistantImage: input.onCiteAssistantImage ?? null,
    host:
      canStart && activeThreadRef
        ? { host: activeThreadRef, start, append: current ? append : undefined }
        : null,
    ask: canStart ? start : sibling,
    image: input.allowImages
      ? async (read: () => Promise<File>, toSide: boolean) => {
          const prepared = await prepareImageForAttachment(
            await read(),
            PROVIDER_SEND_TURN_MAX_IMAGE_BYTES,
            { resize: readResizeImageAttachments() },
          );
          if (!prepared.ok) return false;
          if (!toSide) return addQuotedImage(input.composerDraftTarget, prepared.file);
          if (!canStart) return false;
          if (!panelTarget) return sideChat.openWithSelection({ image: prepared.file });
          const ok = addQuotedImage(panelTarget, prepared.file);
          if (ok) revealSideChat(panelTarget);
          return ok;
        }
      : null,
    terminalProps: canStart
      ? { onAddTerminalContextToSideChat: citeTerminalSelectionToSideChat, hasOpenSideChat }
      : {},
    fileProps: {
      onCiteExcerpt: citeFileExcerptToChat,
      ...(canStart ? { onCiteExcerptToSideChat: citeFileExcerptToSideChat, hasOpenSideChat } : {}),
    },
  };
}

export const CitationContext = createContext<ReturnType<typeof useSideChatCitations> | null>(null);
export const useCitations = () => use(CitationContext);
