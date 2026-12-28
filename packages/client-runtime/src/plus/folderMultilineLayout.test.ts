import { describe, expect, it } from "vite-plus/test";

import { MOBILE_DEFAULT_STORED_LAYOUT, resolveSidebarRowLayout } from "../threadRowLayout.ts";
import { buildFolderMultilineRowLayout } from "./folderMultilineLayout.ts";

describe("buildFolderMultilineRowLayout", () => {
  it("keeps title + time on line 1 and card metadata without project tokens on line 2", () => {
    const mobileDefault = resolveSidebarRowLayout({}, MOBILE_DEFAULT_STORED_LAYOUT);
    const result = buildFolderMultilineRowLayout(mobileDefault);

    expect(result.top.map((t) => `${t.id}${t.form ? `:${t.form}` : ""}`)).toEqual([
      "title:truncate",
      "time",
    ]);
    expect(result.middle).toEqual([]);
    expect(result.bottom.map((t) => `${t.id}${t.form ? `:${t.form}` : ""}`)).toEqual([
      "environment:wide",
      "spacer",
      "terminals",
      "pullRequest",
      "agents",
    ]);
    expect(result.keepLines).toEqual(["bottom"]);
  });

  it("merges top and bottom non-title lines and strips project icons, project names, and stray spacers", () => {
    const custom = resolveSidebarRowLayout(
      {
        top: ["projectIcon", "projectName", "spacer", "branch:wide", "spacer", "time"],
        middle: ["title:wrap", "subagents"],
        bottom: ["spacer", "issues", "spacer", "agents", "spacer"],
        hidden: ["environment", "pullRequest", "terminals"],
        keep: [],
      },
      MOBILE_DEFAULT_STORED_LAYOUT,
    );
    const result = buildFolderMultilineRowLayout(custom);

    expect(result.top.map((t) => `${t.id}${t.form ? `:${t.form}` : ""}`)).toEqual([
      "title:truncate",
      "subagents",
      "time",
    ]);
    expect(result.middle).toEqual([]);
    expect(result.bottom.map((t) => `${t.id}${t.form ? `:${t.form}` : ""}`)).toEqual([
      "branch:wide",
      "spacer",
      "issues",
      "spacer",
      "agents",
    ]);
    expect(result.keepLines).toEqual([]);
  });

  it("drops keepLines when no items remain for line 2", () => {
    const minimal = resolveSidebarRowLayout(
      {
        top: ["projectIcon", "title:wrap", "agents", "time"],
        middle: [],
        bottom: ["projectName"],
        hidden: ["environment", "branch", "pullRequest", "issues", "subagents", "terminals"],
        keep: ["middle", "bottom"],
      },
      MOBILE_DEFAULT_STORED_LAYOUT,
    );
    const result = buildFolderMultilineRowLayout(minimal);

    expect(result.top.map((t) => t.id)).toEqual(["title", "agents", "time"]);
    expect(result.bottom).toEqual([]);
    expect(result.keepLines).toEqual([]);
  });
});
