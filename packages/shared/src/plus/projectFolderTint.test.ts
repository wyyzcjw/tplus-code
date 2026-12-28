import { describe, expect, it } from "vite-plus/test";

import {
  PROJECT_FOLDER_AUTO_TINT_COLORS,
  hashProjectNameToTintColor,
  resolveProjectFolderTintColor,
} from "./projectFolderTint.ts";

describe("projectFolderTint", () => {
  it("hashes project names deterministically and case/whitespace-insensitively", () => {
    const a = hashProjectNameToTintColor("tplus-code");
    const b = hashProjectNameToTintColor("  TPLUS-CODE  ");
    expect(a).toBe(b);
    expect(PROJECT_FOLDER_AUTO_TINT_COLORS).toContain(a);
    expect(a).not.toBe("gray");
  });

  it("prefers explicit lucide or monogram project icon color", () => {
    expect(
      resolveProjectFolderTintColor({
        displayName: "tplus-code",
        projectIcon: { kind: "lucide", name: "folder-code", color: "emerald" },
      }),
    ).toBe("emerald");

    expect(
      resolveProjectFolderTintColor({
        displayName: "tplus-code",
        projectIcon: { kind: "monogram", text: "TP", color: "violet" },
      }),
    ).toBe("violet");
  });

  it("falls back to fallbackIcons before auto-hashing, skipping emoji icons", () => {
    expect(
      resolveProjectFolderTintColor({
        displayName: "tplus-code",
        projectIcon: { kind: "emoji", emoji: "🚀" },
        fallbackIcons: [
          { kind: "emoji", emoji: "✨" },
          { kind: "lucide", name: "rocket", color: "sky" },
        ],
      }),
    ).toBe("sky");

    expect(
      resolveProjectFolderTintColor({
        displayName: "tplus-code",
        projectIcon: { kind: "emoji", emoji: "🚀" },
        fallbackIcons: [{ kind: "emoji", emoji: "✨" }],
      }),
    ).toBe(hashProjectNameToTintColor("tplus-code"));
  });
});
