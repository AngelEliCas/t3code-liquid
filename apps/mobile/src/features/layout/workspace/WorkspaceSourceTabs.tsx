import { useGT, useMessages } from "gt-react-native";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../../components/ui/AppText";
import { SymbolView, type AppSymbolName } from "../../../components/ui/AppSymbol";
import { useControlTheme } from "../../../components/ui/useControlTheme";
import { cn } from "../../../lib/cn";
import { useVisibleThreadShells } from "../../../state/entities";
import { selectedNavigationTab, visibleNavigationTabs } from "./navigation-tab-order";
import {
  NAVIGATION_TAB_ICONS,
  WORKSPACE_TAB_LABELS,
  useHiddenNavigationTabs,
  useNavigationTabOrder,
} from "./navigation-tabs";
import { useSelectWorkspaceTab } from "./useSelectWorkspaceTab";
import { useWorkspaceTabs } from "./WorkspaceTabsContext";

const ROW_HEIGHT = 28;
const ROW_GAP = 2;
const PADDING_TOP = 6;
const PADDING_BOTTOM = 8;
// A system fill that reads on the grey sidebar in light and dark mode alike.
const SELECTED_ROW_COLOR = "rgba(120, 120, 128, 0.16)";

function useSourceTabs() {
  const order = useNavigationTabOrder();
  const hidden = useHiddenNavigationTabs();
  return [...visibleNavigationTabs(order, hidden), "settings" as const];
}

/** The room the source list takes under the sidebar's bar. */
export function useWorkspaceSourceTabsHeight() {
  const count = useSourceTabs().length;
  return PADDING_TOP + count * ROW_HEIGHT + (count - 1) * ROW_GAP + PADDING_BOTTOM + 1;
}

/**
 * The workspace tabs as a Mac sidebar's source list: one labeled row per tab under the sidebar's
 * bar, in place of the floating tab bar at the bottom.
 */
export function WorkspaceSourceTabs() {
  const gt = useGT();
  const m = useMessages();
  const workspace = useWorkspaceTabs()!;
  const order = useNavigationTabOrder();
  const hidden = useHiddenNavigationTabs();
  const tabs = useSourceTabs();
  const selectTab = useSelectWorkspaceTab();
  const threads = useVisibleThreadShells();
  const { colors } = useControlTheme();
  const selected = selectedNavigationTab(
    order,
    workspace.state.selectedTab,
    workspace.settingsOpen,
    hidden,
  );
  const chatCount = threads.filter((thread) => thread.archivedAt === null).length;
  return (
    <View className="bg-grouped-card px-2" style={{ paddingTop: PADDING_TOP, flex: 1 }}>
      <View style={{ gap: ROW_GAP, paddingBottom: PADDING_BOTTOM }}>
        {tabs.map((tab) => {
          const active = tab === selected;
          // Only iOS draws this list; the Android names keep the shared icon type.
          const icon: AppSymbolName =
            tab === "settings" ? { ios: "gearshape", android: "build" } : NAVIGATION_TAB_ICONS[tab];
          const label = tab === "settings" ? gt`Settings` : m(WORKSPACE_TAB_LABELS[tab]);
          const count = tab === "threads" && chatCount > 0 ? chatCount : null;
          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={label}
              onPress={() => selectTab(tab)}
              className="flex-row items-center gap-2 rounded-lg px-2"
              style={{
                height: ROW_HEIGHT,
                backgroundColor: active ? SELECTED_ROW_COLOR : undefined,
              }}
            >
              <View className="w-5 items-center">
                <SymbolView
                  name={icon}
                  size={15}
                  tintColor={active ? colors["--color-primary"] : colors["--color-icon"]}
                />
              </View>
              <Text
                className={cn(
                  "min-w-0 flex-1 text-sm text-drawer-foreground",
                  active && "font-t3-semibold",
                )}
                numberOfLines={1}
              >
                {label}
              </Text>
              {count !== null ? (
                <Text className="text-xs tabular-nums text-drawer-foreground-muted">{count}</Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <View className="mx-2 h-px bg-border" />
    </View>
  );
}
