import { describe, expect, it } from "vite-plus/test";

import {
  findAgentCreatedWorktree,
  parseGitWorktreeAdd,
  selectAgentWorktreeAdditions,
} from "./agentWorktree.ts";

describe("agentWorktree", () => {
  it("parses branch and path suffix from git worktree add commands", () => {
    expect(parseGitWorktreeAdd("../repo-wt -b feat/smooth-motion main")).toEqual({
      branch: "feat/smooth-motion",
      pathSuffix: "repo-wt",
    });
    expect(parseGitWorktreeAdd('"$HOME/worktrees/my-branch" existing-branch')).toEqual({
      branch: "existing-branch",
      pathSuffix: "worktrees/my-branch",
    });
  });

  it("selects only completed git worktree add commands", () => {
    const structure = {
      turnItems: [
        {
          type: "command_execution",
          status: "completed",
          input: "git worktree add ../demo-wt -b feat/demo",
        },
        {
          type: "command_execution",
          status: "failed",
          input: "git worktree add ../broken-wt -b feat/broken",
        },
        {
          type: "command_execution",
          status: "completed",
          input: "git status",
        },
      ],
    };

    expect(selectAgentWorktreeAdditions(structure)).toBe("../demo-wt -b feat/demo");
  });

  it("matches a unique active worktree and skips dismissed or ambiguous matches", () => {
    const refs = [
      { name: "main", isRemote: false, worktreePath: "/repo" },
      { name: "feat/demo", isRemote: false, worktreePath: "/worktrees/demo-wt" },
    ];
    expect(
      findAgentCreatedWorktree({
        additions: "../demo-wt -b feat/demo",
        refs,
        projectCwd: "/repo",
        isDismissed: () => false,
      }),
    ).toEqual({
      branch: "feat/demo",
      worktreePath: "/worktrees/demo-wt",
    });

    expect(
      findAgentCreatedWorktree({
        additions: "../demo-wt -b feat/demo",
        refs,
        projectCwd: "/repo",
        isDismissed: (path) => path === "/worktrees/demo-wt",
      }),
    ).toBeNull();

    expect(
      findAgentCreatedWorktree({
        additions: "../a -b feat/a\n../b -b feat/b",
        refs: [
          { name: "feat/a", isRemote: false, worktreePath: "/worktrees/a" },
          { name: "feat/b", isRemote: false, worktreePath: "/worktrees/b" },
        ],
        projectCwd: "/repo",
        isDismissed: () => false,
      }),
    ).toBeNull();
  });
});
