import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import {
  findAgentCreatedWorktree,
  selectAgentWorktreeAdditions,
} from "@t3tools/client-runtime/plus/agentWorktree";
import type { ThreadStructureRuntime } from "@t3tools/client-runtime/state/shell";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import { isWorktreeChangeBlocked } from "../../components/BranchToolbar.logic";
import { useStableCallback } from "../../hooks/useStableCallback";
import { readThreadShell, useThreadStructureValue } from "../../state/entities";
import { threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { vcsEnvironment } from "../../state/vcs";
import { usePlusFlag } from "../usePlusFlag";

const MAX_SETTLED_ENTRIES = 100;

interface AgentWorktreeSyncState {
  readonly previewByThread: Readonly<Record<string, string>>;
  readonly settledKeys: ReadonlyArray<string>;
}

const useAgentWorktreeStore = create<AgentWorktreeSyncState>()(
  persist((): AgentWorktreeSyncState => ({ previewByThread: {}, settledKeys: [] }), {
    name: "tplus:agent-worktree-sync",
    partialize: ({ settledKeys }) => ({ settledKeys }),
  }),
);

function setPreviewWorktree(threadKey: string, worktreePath: string | null) {
  const { previewByThread } = useAgentWorktreeStore.getState();
  if ((previewByThread[threadKey] ?? null) === worktreePath) return;
  const { [threadKey]: _removed, ...rest } = previewByThread;
  useAgentWorktreeStore.setState({
    previewByThread: worktreePath === null ? rest : { ...rest, [threadKey]: worktreePath },
  });
}

const settledKeyFor = (threadKey: string, worktreePath: string) => `${threadKey}|${worktreePath}`;

function markSettled(threadKey: string, worktreePath: string) {
  const { settledKeys } = useAgentWorktreeStore.getState();
  const nextKey = settledKeyFor(threadKey, worktreePath);
  if (settledKeys.includes(nextKey)) return;
  useAgentWorktreeStore.setState({
    settledKeys: [...settledKeys, nextKey].slice(-MAX_SETTLED_ENTRIES),
  });
}

/** Manual branch selection overrides any tracked agent worktree for this thread. */
export function dismissTrackedAgentWorktree(threadRef: ScopedThreadRef) {
  const key = scopedThreadKey(threadRef);
  const trackedPath = useAgentWorktreeStore.getState().previewByThread[key];
  if (trackedPath === undefined) return;
  markSettled(key, trackedPath);
  setPreviewWorktree(key, null);
}

export function useTrackedAgentWorktree(threadRef: ScopedThreadRef): string | null {
  const enabled = usePlusFlag(threadRef.environmentId, "plus.workspace.agentWorktreeSync");
  const key = scopedThreadKey(threadRef);
  const tracked = useAgentWorktreeStore((state) => state.previewByThread[key] ?? null);
  return enabled ? tracked : null;
}

/**
 * Tracks a git worktree created by the agent via terminal commands: previews it immediately
 * in the branch toolbar and attaches it to thread metadata once the turn completes.
 */
export function useAgentWorktreeSync(input: {
  readonly enabled: boolean;
  readonly threadRef: ScopedThreadRef;
  readonly detailRef: ScopedThreadRef | null;
  readonly projectCwd: string | null;
  readonly runtime: ThreadStructureRuntime | null;
}): void {
  const { enabled, threadRef, detailRef, projectCwd, runtime } = input;
  const { environmentId, threadId } = threadRef;
  const threadKey = scopedThreadKey(threadRef);
  const additions = useThreadStructureValue(
    enabled ? detailRef : null,
    selectAgentWorktreeAdditions,
  );
  const readRefs = useAtomCommand(vcsEnvironment.readRefs, { reportFailure: false });
  const updateThreadMetadata = useOrchestrationCommand(threadEnvironment.updateMetadata, {
    reportFailure: false,
  });
  const turnActive = isWorktreeChangeBlocked({
    runtime,
    currentWorktreePath: null,
    nextWorktreePath: "",
  });

  const sync = useStableCallback(
    async (shouldAttach: boolean, isStale: () => boolean, cwd: string | null) => {
      if (cwd === null) return;
      const result = await readRefs({
        environmentId,
        input: { cwd, refKind: "local", refresh: true, limit: 200 },
      });
      if (isStale() || result._tag !== "Success") return;
      const { settledKeys } = useAgentWorktreeStore.getState();
      const match = findAgentCreatedWorktree({
        additions,
        refs: result.value.refs,
        projectCwd: cwd,
        isDismissed: (worktreePath) => settledKeys.includes(settledKeyFor(threadKey, worktreePath)),
      });
      setPreviewWorktree(threadKey, match?.worktreePath ?? null);
      if (match === null || !shouldAttach) return;
      if (readThreadShell(threadRef)?.worktreePath !== null) return;
      const updated = await updateThreadMetadata({
        environmentId,
        input: { threadId, branch: match.branch, worktreePath: match.worktreePath },
      });
      if (updated._tag === "Success") {
        markSettled(threadKey, match.worktreePath);
      }
    },
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- terminal commands create or remove git worktrees out-of-band, so git refs are polled when commands finish or the turn settles
  useEffect(() => {
    if (!enabled || additions === "") {
      setPreviewWorktree(threadKey, null);
      return;
    }
    let stale = false;
    void sync(!turnActive, () => stale, projectCwd);
    return () => {
      stale = true;
    };
  }, [additions, enabled, projectCwd, sync, threadKey, turnActive]);
}
