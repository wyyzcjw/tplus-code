import type { VcsRef } from "@t3tools/contracts/git";
import { workspaceRelativeFilePath } from "@t3tools/shared/path";

const WORKTREE_ADD_PATTERN = /\bgit\b[^\n;&|]*?\sworktree\s+add\s+([^\n;&|]+)/g;
const SHELL_WORD_PATTERN = /"([^"]*)"|'([^']*)'|(\S+)/g;

export interface ParsedGitWorktreeAdd {
  readonly branch: string | null;
  readonly pathSuffix: string | null;
}

/**
 * Extracts deduplicated successful `git worktree add` argument strings from a thread structure.
 * Returns a stable string so selectors avoid unnecessary re-renders when nothing changed.
 */
export function selectAgentWorktreeAdditions(
  structure: {
    readonly turnItems?: ReadonlyArray<{
      readonly type: string;
      readonly status?: string | undefined;
      readonly input?: unknown;
    }>;
  } | null,
): string {
  const seen = new Set<string>();
  const additions: string[] = [];
  for (const item of structure?.turnItems ?? []) {
    if (item.type !== "command_execution" || item.status !== "completed") continue;
    if (typeof item.input !== "string" || !item.input.includes("worktree")) continue;
    const normalized = item.input.replaceAll("\\\n", " ");
    for (const match of normalized.matchAll(WORKTREE_ADD_PATTERN)) {
      const rest = match[1]?.trim();
      if (rest && !seen.has(rest)) {
        seen.add(rest);
        additions.push(rest);
      }
    }
  }
  return additions.join("\n");
}

export function parseGitWorktreeAdd(argsText: string): ParsedGitWorktreeAdd {
  const words: string[] = [];
  for (const match of argsText.matchAll(SHELL_WORD_PATTERN)) {
    words.push(match[1] ?? match[2] ?? match[3] ?? "");
  }
  const positional: string[] = [];
  let createdBranch: string | null = null;
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index]!;
    if (word === "-b" || word === "-B") {
      index += 1;
      createdBranch = words[index] ?? null;
    } else if (word === "--reason") {
      index += 1;
    } else if (!word.startsWith("-") && !/^\d*[<>]/.test(word)) {
      positional.push(word);
    }
  }
  const rawPath = (positional[0] ?? "").replace(/^(?:\$\{?\w+\}?|~|\.{1,2})(?:\/|$)/, "");
  const suffix = rawPath.replace(/^(?:\.{1,2}\/)+/, "").replace(/^\/|\/$/g, "");
  return {
    branch: createdBranch ?? positional[1] ?? null,
    pathSuffix: suffix === "" || suffix.includes("$") ? null : suffix,
  };
}

function resolveRefWorktreePath(input: {
  readonly projectCwd: string;
  readonly projectCheckoutRoot?: string | undefined;
  readonly ref: Pick<VcsRef, "worktreePath">;
}): string | null {
  const worktreePath = input.ref.worktreePath;
  if (!worktreePath) return null;
  const isProjectCheckout =
    input.projectCheckoutRoot === undefined
      ? workspaceRelativeFilePath(input.projectCwd, worktreePath) !== null
      : workspaceRelativeFilePath(input.projectCheckoutRoot, worktreePath) === ".";
  return isProjectCheckout ? null : worktreePath;
}

/**
 * Matches a single still-active worktree created by the agent in the terminal.
 * Returns null if multiple candidates exist so parallel worktree setups are not guessed.
 */
export function findAgentCreatedWorktree(input: {
  readonly additions: string;
  readonly refs: ReadonlyArray<Pick<VcsRef, "name" | "isRemote" | "worktreePath">>;
  readonly projectCwd: string;
  readonly projectCheckoutRoot?: string | undefined;
  readonly isDismissed: (worktreePath: string) => boolean;
}): { readonly branch: string; readonly worktreePath: string } | null {
  if (input.additions === "") return null;
  const parsed = input.additions.split("\n").map(parseGitWorktreeAdd);
  const matches: Array<{ readonly branch: string; readonly worktreePath: string }> = [];
  for (const ref of input.refs) {
    if (ref.isRemote) continue;
    const worktreePath = resolveRefWorktreePath({
      projectCwd: input.projectCwd,
      projectCheckoutRoot: input.projectCheckoutRoot,
      ref,
    });
    if (worktreePath === null || input.isDismissed(worktreePath)) continue;
    const normalizedPath = worktreePath.replaceAll("\\", "/");
    const matched = parsed.some(
      (entry) =>
        entry.branch === ref.name ||
        (entry.pathSuffix !== null && normalizedPath.endsWith(`/${entry.pathSuffix}`)),
    );
    if (matched) {
      matches.push({ branch: ref.name, worktreePath });
    }
  }
  return matches.length === 1 ? matches[0]! : null;
}
