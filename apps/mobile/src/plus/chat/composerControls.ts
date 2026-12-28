import { msg } from "gt-react-native";

import type { Preferences } from "../../persistence/mobile-preferences";

export const COMPOSER_ATTACHMENT_ACTIONS = [
  {
    id: "camera",
    preference: "showCameraAction",
    title: msg("Take Photo or Video"),
    image: "camera",
  },
  {
    id: "photos",
    preference: "showPhotoLibraryAction",
    title: msg("Photo Library"),
    image: "photo",
  },
  {
    id: "files",
    preference: "showFilesAction",
    title: msg("Choose Files"),
    image: "folder",
  },
] as const;

export type ComposerAttachmentAction = (typeof COMPOSER_ATTACHMENT_ACTIONS)[number];
export type ComposerAttachmentActionId = ComposerAttachmentAction["id"];
export type ComposerAttachmentPreferenceKey = ComposerAttachmentAction["preference"];

export function isVoiceInputButtonVisible(input: {
  readonly chatEnhancementsEnabled: boolean;
  readonly preferences: Pick<Preferences, "showVoiceInputButton"> | undefined;
  readonly phase: string;
}): boolean {
  if (!input.chatEnhancementsEnabled) return true;
  if (input.phase !== "idle" && input.phase !== "error") return true;
  return input.preferences?.showVoiceInputButton === true;
}

export function filterEnabledAttachmentActions(input: {
  readonly chatEnhancementsEnabled: boolean;
  readonly preferences:
    | Pick<Preferences, "showCameraAction" | "showPhotoLibraryAction" | "showFilesAction">
    | undefined;
  readonly supportsFiles: boolean;
}) {
  return COMPOSER_ATTACHMENT_ACTIONS.filter(({ id, preference }) => {
    if (id === "files" && !input.supportsFiles) return false;
    if (!input.chatEnhancementsEnabled) return true;
    return input.preferences?.[preference] !== false;
  });
}

const BROWSER_ACTION = { id: "browser", title: msg("In-app browser"), image: "globe" } as const;
const SECRET_ACTION = { id: "secret", title: msg("Add Secret"), image: "lock" } as const;
export type ComposerMenuAction =
  | ComposerAttachmentAction
  | typeof BROWSER_ACTION
  | typeof SECRET_ACTION;

export function resolveComposerAttachmentPresentation(input: {
  readonly chatEnhancementsEnabled: boolean;
  readonly quickPhotoSheetEnabled: boolean;
  readonly supportsNativePhotoSheet: boolean;
  readonly isComposer: boolean;
  readonly showBrowser: boolean;
  readonly supportsSecret: boolean;
  readonly preferences:
    | Pick<Preferences, "showCameraAction" | "showPhotoLibraryAction" | "showFilesAction">
    | undefined;
  readonly supportsFiles: boolean;
}) {
  const attachments = filterEnabledAttachmentActions(input);
  const actions = [
    ...attachments,
    ...(input.showBrowser ? [BROWSER_ACTION] : []),
    ...(input.supportsSecret ? [SECRET_ACTION] : []),
  ];
  const quickPhotos =
    input.quickPhotoSheetEnabled &&
    input.supportsNativePhotoSheet &&
    attachments.some((action) => action.id === "photos");
  const secondaryActions = quickPhotos
    ? actions.filter((action) => action.id !== "photos" && action.id !== "browser")
    : [];
  if (quickPhotos) {
    return {
      mode: input.isComposer ? "quick-menu" : "photo-sheet",
      actions,
      secondaryActions,
    } as const;
  }
  if (actions.length === 0) return { mode: "none", actions, secondaryActions } as const;
  const direct = input.chatEnhancementsEnabled && !input.showBrowser && actions.length === 1;
  return { mode: direct ? "single" : "menu", actions, secondaryActions } as const;
}
