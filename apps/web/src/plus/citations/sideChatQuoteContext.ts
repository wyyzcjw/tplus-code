import { htmlRenderCitation } from "@t3tools/client-runtime/html-render-citation";
import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";
import type { MessageId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { createContext, use } from "react";

type Cite = (citation: AssistantCitation) => boolean;

export const SideChatQuoteContext = createContext<{
  readonly host: ScopedThreadRef;
  readonly start: Cite;
  readonly append: Cite | undefined;
} | null>(null);

export const HtmlRenderQuoteSourceContext = createContext<{
  readonly threadRef: ScopedThreadRef;
  readonly messageId: MessageId;
} | null>(null);

/** Allows inline and expanded HTML previews to append quotes to the host's active side chat. */
export function useAppendHtmlToSideChat() {
  const source = use(HtmlRenderQuoteSourceContext);
  const chat = use(SideChatQuoteContext);
  const append = chat?.append;
  if (
    !source ||
    !append ||
    source.threadRef.environmentId !== chat.host.environmentId ||
    source.threadRef.threadId !== chat.host.threadId
  ) {
    return undefined;
  }
  return (text: string) => append(htmlRenderCitation(source.threadRef, source.messageId, text));
}
