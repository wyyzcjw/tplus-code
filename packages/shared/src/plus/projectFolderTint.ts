import type { ProjectIconColor, ProjectIconOverride } from "@t3tools/contracts/project";

export const PROJECT_FOLDER_AUTO_TINT_COLORS: readonly ProjectIconColor[] = [
  "red",
  "orange",
  "amber",
  "yellow",
  "lime",
  "green",
  "emerald",
  "teal",
  "cyan",
  "sky",
  "blue",
  "indigo",
  "violet",
  "purple",
  "fuchsia",
  "pink",
  "rose",
] as const;

export function hashProjectNameToTintColor(displayName: string): ProjectIconColor {
  const normalized = displayName.trim().toLowerCase();
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return PROJECT_FOLDER_AUTO_TINT_COLORS[(hash >>> 0) % PROJECT_FOLDER_AUTO_TINT_COLORS.length]!;
}

export function resolveProjectFolderTintColor(input: {
  readonly displayName: string;
  readonly projectIcon?: ProjectIconOverride | null | undefined;
  readonly fallbackIcons?: ReadonlyArray<ProjectIconOverride | null | undefined> | undefined;
}): ProjectIconColor {
  if (input.projectIcon && input.projectIcon.kind !== "emoji") {
    return input.projectIcon.color;
  }
  if (input.fallbackIcons) {
    for (const icon of input.fallbackIcons) {
      if (icon && icon.kind !== "emoji") {
        return icon.color;
      }
    }
  }
  return hashProjectNameToTintColor(input.displayName);
}
