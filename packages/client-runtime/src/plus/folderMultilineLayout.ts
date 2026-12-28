import type { SidebarRowLayout, SidebarRowToken } from "../threadRowLayout.ts";

const VISIBLE_LINES = ["top", "middle", "bottom"] as const;

function withoutFolderItems(tokens: ReadonlyArray<SidebarRowToken>): SidebarRowToken[] {
  return tokens.filter(
    (token) =>
      token.id !== "projectIcon" &&
      token.id !== "projectName" &&
      token.id !== "title" &&
      token.id !== "time",
  );
}

function withoutStraySpacers(tokens: ReadonlyArray<SidebarRowToken>): SidebarRowToken[] {
  return tokens.filter(
    (token, index) =>
      token.id !== "spacer" ||
      (index > 0 &&
        index < tokens.length - 1 &&
        tokens[index - 1]?.id !== "spacer" &&
        tokens.slice(index + 1).some((next) => next.id !== "spacer")),
  );
}

/**
 * Adapts a thread card layout for two-line project-folder rows on mobile:
 * line 1 shows the truncated title, any sibling items on the title's line, and time/status;
 * line 2 merges the remaining card items while omitting project icon and project name.
 */
export function buildFolderMultilineRowLayout(layout: SidebarRowLayout): SidebarRowLayout {
  const titleLine =
    VISIBLE_LINES.find((line) => layout[line].some((token) => token.id === "title")) ?? "top";
  const titleToken = layout[titleLine].find((token) => token.id === "title") ?? {
    id: "title" as const,
    form: "truncate" as const,
    key: "title",
  };
  const titleLineRest = withoutStraySpacers(withoutFolderItems(layout[titleLine]));
  const bottomTokens = withoutStraySpacers(
    VISIBLE_LINES.filter((line) => line !== titleLine).flatMap((line) =>
      withoutFolderItems(layout[line]),
    ),
  );

  return {
    top: [
      { ...titleToken, form: "truncate" },
      ...titleLineRest,
      { id: "time", form: null, key: "time" },
    ],
    middle: [],
    bottom: bottomTokens,
    hidden: layout.hidden,
    keepLines: layout.keepLines.length > 0 && bottomTokens.length > 0 ? ["bottom"] : [],
  };
}
