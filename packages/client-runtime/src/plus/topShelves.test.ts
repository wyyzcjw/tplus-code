import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { describe, expect, it } from "vite-plus/test";

import type { EnvironmentThreadShell } from "../state/models.ts";
import { previewThreads } from "../threadRowPreviewThreads.ts";
import { buildThreadListItems, buildThreadListRowItems } from "../state/threadList.ts";
import { resolveCompletedShelfExpanded, resolveTopShelfBucket } from "./topShelves.ts";

const NOW = "2026-06-02T00:00:00.000Z";
const ENV_ID = EnvironmentId.make("environment-1");
const SAMPLES = previewThreads({
  environmentId: ENV_ID,
  providerInstanceId: ProviderInstanceId.make("codex"),
  now: Date.parse(NOW),
  random: null,
}).map((sample) => ({ ...sample.thread, pinnedAt: null, settledOverride: null }));

const BASE: EnvironmentThreadShell = SAMPLES[2]!;

function makeThread(
  id: string,
  overrides: Partial<EnvironmentThreadShell> = {},
): EnvironmentThreadShell {
  return {
    ...BASE,
    id: ThreadId.make(id),
    projectId: ProjectId.make("project-1"),
    pinnedAt: null,
    settledOverride: null,
    snoozedAt: null,
    snoozedUntil: null,
    hasPendingApprovals: false,
    hasPendingUserInput: false,
    pendingUserInputAt: null,
    hasActionableProposedPlan: false,
    pendingGuestMessageCount: 0,
    pendingSubagentRequest: null,
    remoteWorking: false,
    lastVisitedAt: "2026-06-01T23:59:00.000Z",
    source: {
      ...BASE.source,
      pendingRuntimeRequest: null,
      latestRunQuiet: false,
    },
    latestRun: BASE.latestRun
      ? {
          ...BASE.latestRun,
          status: "completed" as const,
          completedAt: "2026-06-01T23:30:00.000Z",
        }
      : null,
    ...overrides,
  };
}

describe("topShelves", () => {
  it("keeps pinned rows first, then attention, unread completions, drafts and work without splitting manual groups", () => {
    const pinned = makeThread("pinned", { pinnedAt: "2026-06-01T20:00:00.000Z" });
    const unseenCompleted = makeThread("completed-unseen", {
      lastVisitedAt: "2026-06-01T23:00:00.000Z",
      latestRun: {
        ...makeThread("x").latestRun!,
        status: "completed",
        completedAt: "2026-06-01T23:50:00.000Z",
      },
    });
    const group = { id: "group", name: "Team" };
    const grouped = makeThread("grouped", { group, hasPendingUserInput: true });
    const input = makeThread("input", { hasPendingUserInput: true });
    const draft = makeThread("draft");
    const approval = makeThread("completed-approval", { hasPendingApprovals: true });
    const working = makeThread("working", { remoteWorking: true });
    const recent = makeThread("recent", { lastVisitedAt: "2026-06-01T23:59:00.000Z" });
    const snoozed = makeThread("snoozed", {
      snoozedAt: "2026-06-01T22:00:00.000Z",
      snoozedUntil: "2026-06-03T00:00:00.000Z",
    });
    const settled = makeThread("settled", { settledOverride: "settled" });

    const layout = buildThreadListItems({
      threads: [
        settled,
        snoozed,
        recent,
        working,
        draft,
        approval,
        unseenCompleted,
        pinned,
        grouped,
        input,
      ],
      promotedDraftThreadKeys: new Set([
        `${ENV_ID}:draft`,
        `${ENV_ID}:completed-unseen`,
        `${ENV_ID}:input`,
        `${ENV_ID}:grouped`,
      ]),
      environmentId: null,
      searchQuery: "",
      now: NOW,
      workingShelfEnabled: true,
      workingShelfPosition: "top",
      workingShelfExpanded: true,
      completedShelfExpanded: true,
      snoozedShelfExpanded: true,
      settledShelfExpanded: true,
      isWorking: (thread) => thread.id === working.id,
    });

    const rows = buildThreadListRowItems({
      ...layout,
      pendingTasks: [],
      workingShelfExpanded: true,
      completedShelfExpanded: true,
      snoozedShelfExpanded: true,
      settledShelfExpanded: true,
    });

    expect(rows.map((row) => (row.type === "list-thread" ? row.item.thread.id : row.type))).toEqual(
      [
        "pinned",
        "list-completed-shelf",
        "completed-approval",
        "input",
        "completed-unseen",
        "draft",
        "list-working-shelf",
        "working",
        "list-group",
        "grouped",
        "list-recent-section",
        "recent",
        "list-snoozed-shelf",
        "snoozed",
        "list-settled-shelf",
        "settled",
      ],
    );
  });

  it("hides Completed when empty, drops visited threads back into Recent, and resolves buckets", () => {
    const completed = makeThread("completed", {
      lastVisitedAt: "2026-06-01T23:00:00.000Z",
      latestRun: {
        ...makeThread("x").latestRun!,
        status: "completed",
        completedAt: "2026-06-01T23:55:00.000Z",
      },
    });
    expect(resolveTopShelfBucket(completed, { now: NOW })).toBe("completed");
    const visited = { ...completed, lastVisitedAt: "2026-06-01T23:59:00.000Z" };
    expect(resolveTopShelfBucket(visited, { now: NOW })).toBeNull();
    expect(resolveCompletedShelfExpanded({})).toBe(true);
    expect(resolveCompletedShelfExpanded({ plusCompletedShelfExpanded: false })).toBe(false);
  });
});
