import { describe, expect, it } from "vite-plus/test";

import { mentionsQueuedSkill } from "./queuedSkillGuard.ts";

describe("mentionsQueuedSkill", () => {
  const skills = [{ name: "review" }, { name: "sync-upstream" }, { name: "deploy:prod" }];

  it("matches known skill mentions in queued text", () => {
    expect(mentionsQueuedSkill("Please run $review on this diff", skills)).toBe(true);
    expect(mentionsQueuedSkill("$sync-upstream now", skills)).toBe(true);
    expect(mentionsQueuedSkill("Run **$deploy:prod**.", skills)).toBe(true);
  });

  it("ignores currency amounts, unknown tokens, and empty inputs", () => {
    expect(mentionsQueuedSkill("Budget is $40k for Q4", skills)).toBe(false);
    expect(mentionsQueuedSkill("Try $unknown-skill next", skills)).toBe(false);
    expect(mentionsQueuedSkill("", skills)).toBe(false);
    expect(mentionsQueuedSkill("$review", [])).toBe(false);
  });
});
