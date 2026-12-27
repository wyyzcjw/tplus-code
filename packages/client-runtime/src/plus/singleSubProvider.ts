import type { SubProviderGroup } from "../providerSubProviders.ts";

export function shouldFlattenSingleSubProvider(grouped: {
  readonly ungrouped: readonly unknown[];
  readonly groups: readonly SubProviderGroup<unknown>[];
}) {
  const [only] = grouped.groups;
  return (
    grouped.ungrouped.length === 0 &&
    grouped.groups.length === 1 &&
    only !== undefined &&
    only.subProvider.unavailableReason === undefined &&
    only.models.length > 0
  );
}
