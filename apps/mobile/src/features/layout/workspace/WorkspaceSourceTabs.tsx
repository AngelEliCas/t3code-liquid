import { useGT, useMessages } from "gt-react-native";
import { Pressable, View } from "react-native";

import { GlassSurface } from "../../../components/ui/GlassSurface";
import { SymbolView, type AppSymbolName } from "../../../components/ui/AppSymbol";
import { useControlTheme } from "../../../components/ui/useControlTheme";
import { selectedNavigationTab, visibleNavigationTabs } from "./navigation-tab-order";
import {
  NAVIGATION_TAB_ICONS,
  WORKSPACE_TAB_LABELS,
  useHiddenNavigationTabs,
  useNavigationTabOrder,
} from "./navigation-tabs";
import { useSelectWorkspaceTab } from "./useSelectWorkspaceTab";
import { useWorkspaceCompose } from "./useWorkspaceCompose";
import { useWorkspaceTabs } from "./WorkspaceTabsContext";

const ROW_HEIGHT = 36;
const ROW_GAP = 8;

/** The room the source tabs take under the sidebar's bar. */
export const WORKSPACE_SOURCE_TABS_HEIGHT = ROW_GAP + ROW_HEIGHT + ROW_GAP;

/**
 * The workspace tabs as a Mac sidebar's source picker: one row of icons under the sidebar's bar,
 * with compose at its end, in place of the floating tab bar at the bottom.
 */
export function WorkspaceSourceTabs() {
  const gt = useGT();
  const m = useMessages();
  const workspace = useWorkspaceTabs()!;
  const order = useNavigationTabOrder();
  const hidden = useHiddenNavigationTabs();
  const selectTab = useSelectWorkspaceTab();
  const compose = useWorkspaceCompose();
  const { colors } = useControlTheme();
  const tabs = [...visibleNavigationTabs(order, hidden), "settings" as const];
  const selected = selectedNavigationTab(
    order,
    workspace.state.selectedTab,
    workspace.settingsOpen,
    hidden,
  );
  return (
    <View className="flex-row items-center gap-2 px-2" style={{ paddingTop: ROW_GAP }}>
      <GlassSurface
        glassEffectStyle="regular"
        className="flex-1 flex-row items-center justify-around px-1"
        style={{ height: ROW_HEIGHT, borderRadius: ROW_HEIGHT / 2 }}
      >
        {tabs.map((tab) => {
          const active = tab === selected;
          // Only iOS draws this row; the Android names keep the shared icon type.
          const icon: AppSymbolName =
            tab === "settings"
              ? { ios: "gearshape", android: "build" }
              : tab === "threads" && active
                ? { ios: "text.bubble.fill", android: "chat" }
                : NAVIGATION_TAB_ICONS[tab];
          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={tab === "settings" ? gt`Settings` : m(WORKSPACE_TAB_LABELS[tab])}
              hitSlop={4}
              onPress={() => selectTab(tab)}
              className="items-center justify-center rounded-full"
              style={{
                width: 40,
                height: 28,
                backgroundColor: active ? colors["--color-subtle-strong"] : undefined,
              }}
            >
              <SymbolView
                name={icon}
                size={17}
                tintColor={active ? colors["--color-primary"] : colors["--color-icon"]}
              />
            </Pressable>
          );
        })}
      </GlassSurface>
      {compose ? (
        <GlassSurface
          glassEffectStyle="regular"
          style={{ width: ROW_HEIGHT, height: ROW_HEIGHT, borderRadius: ROW_HEIGHT / 2 }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={compose.label}
            onPress={compose.onPress}
            className="flex-1 items-center justify-center"
          >
            <SymbolView name="square.and.pencil" size={17} tintColor={colors["--color-icon"]} />
          </Pressable>
        </GlassSurface>
      ) : null}
    </View>
  );
}
