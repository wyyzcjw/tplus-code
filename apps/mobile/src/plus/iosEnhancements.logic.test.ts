import { describe, expect, it } from "vite-plus/test";
import { resolveComposerAttachmentPresentation } from "./chat/composerControls";
import { resolveReasoningPowerVisuals } from "./reasoning-slider/reasoningSlider.logic";

describe("iOS enhancements T30-T31 logic", () => {
  it("keeps the browser in the tap menu and reserves the composer hold for T30", () => {
    const input = {
      isComposer: true,
      showBrowser: true,
      supportsSecret: true,
      chatEnhancementsEnabled: true,
      quickPhotoSheetEnabled: true,
      supportsNativePhotoSheet: true,
      preferences: undefined,
      supportsFiles: true,
    };
    const result = resolveComposerAttachmentPresentation(input);
    expect(result.mode).toBe("quick-menu");
    expect(result.actions.map((action) => action.id)).toEqual([
      "camera",
      "photos",
      "files",
      "browser",
      "secret",
    ]);
    expect(result.secondaryActions.map((action) => action.id)).toEqual([
      "camera",
      "files",
      "secret",
    ]);
    expect(resolveComposerAttachmentPresentation({ ...input, showBrowser: false }).mode).toBe(
      "quick-menu",
    );
    expect(
      resolveComposerAttachmentPresentation({ ...input, quickPhotoSheetEnabled: false }).mode,
    ).toBe("menu");
    expect(
      resolveComposerAttachmentPresentation({ ...input, isComposer: false, showBrowser: false })
        .mode,
    ).toBe("photo-sheet");
    const browserOnly = resolveComposerAttachmentPresentation({
      ...input,
      supportsSecret: false,
      supportsFiles: false,
      preferences: { showPhotoLibraryAction: false, showCameraAction: false },
    });
    expect(browserOnly.mode).toBe("menu");
    expect(browserOnly.actions.map((action) => action.id)).toEqual(["browser"]);
  });

  it("falls back to upstream menu when T30 is disabled (Vanilla) or native module absent", () => {
    const vanilla = resolveComposerAttachmentPresentation({
      isComposer: true,
      showBrowser: false,
      supportsSecret: false,
      chatEnhancementsEnabled: false,
      quickPhotoSheetEnabled: false,
      supportsNativePhotoSheet: true,
      preferences: { showCameraAction: false },
      supportsFiles: true,
    });
    expect(vanilla.mode).toBe("menu");
    expect(vanilla.actions.map((action) => action.id)).toEqual(["camera", "photos", "files"]);

    const noNative = resolveComposerAttachmentPresentation({
      isComposer: true,
      showBrowser: false,
      supportsSecret: false,
      chatEnhancementsEnabled: true,
      quickPhotoSheetEnabled: true,
      supportsNativePhotoSheet: false,
      preferences: { showCameraAction: false, showFilesAction: false },
      supportsFiles: true,
    });
    expect(noNative.mode).toBe("single");
    expect(noNative.actions.map((action) => action.id)).toEqual(["photos"]);
  });

  it("resolves neutral, cobalt, and prism tiers across reasoning choices", () => {
    expect(
      resolveReasoningPowerVisuals({ selectedId: "low", selectedIndex: 0, count: 4 }),
    ).toMatchObject({ tier: "neutral", density: "low" });
    expect(
      resolveReasoningPowerVisuals({ selectedId: "high", selectedIndex: 2, count: 4 }),
    ).toMatchObject({ tier: "cobalt", density: "high" });
    expect(
      resolveReasoningPowerVisuals({ selectedId: "ultrathink", selectedIndex: 3, count: 4 }),
    ).toMatchObject({ tier: "prism", density: "max", ratio: 1 });
  });
});
