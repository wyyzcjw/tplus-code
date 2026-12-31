import { SKILL_MENTION_PATTERN } from "../composerInlineTokens.ts";

/**
 * Returns true when a queued message invokes a known skill (`$skill`).
 * The runtime requires a fresh turn for skill prompts rather than steering mid-turn.
 */
export function mentionsQueuedSkill(
  text: string,
  skills: ReadonlyArray<{ readonly name: string }>,
): boolean {
  if (text.length === 0 || skills.length === 0) return false;
  const knownSkills = new Set<string>();
  for (const skill of skills) {
    knownSkills.add(skill.name);
  }
  SKILL_MENTION_PATTERN.lastIndex = 0;
  for (const match of text.matchAll(SKILL_MENTION_PATTERN)) {
    const name = match[2];
    if (name && knownSkills.has(name)) {
      return true;
    }
  }
  return false;
}
