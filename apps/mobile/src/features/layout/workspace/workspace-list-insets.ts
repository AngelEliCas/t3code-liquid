import { use } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NATIVE_LIQUID_GLASS_SUPPORTED } from "../../../native/native-glass";
import { ColumnTopAccessoryInsetContext } from "../../../native/v5-workspace-context";

/** How far an empty workspace list keeps its message below a glass bar and its search. */
export function useWorkspaceListEmptyTopInset(): number {
  const insets = useSafeAreaInsets();
  const accessory = use(ColumnTopAccessoryInsetContext);
  return NATIVE_LIQUID_GLASS_SUPPORTED ? insets.top + 72 + accessory : 0;
}
