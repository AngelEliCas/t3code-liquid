import { HeaderHeightContext } from "@react-navigation/elements";
import { useGT } from "gt-react-native";
import { useSyncExternalStore, type ReactNode } from "react";
import { View } from "react-native";
import { Split, Stack } from "react-native-screens";

import { RenderErrorBoundary, RenderFailureView } from "../../components/RenderErrorBoundary";
import { PaneContext } from "../../components/ui/Pane";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import {
  NativeColumnLayoutMetricsContext,
  useNativeColumnLayoutMetrics,
} from "../../native/native-layout-metrics";
import { GLASS_HEADER_OPTIONS } from "../../native/glass-header-options";
import { NativeColumnContent } from "../../native/NativeColumnContent.ios";
import { V5StackHeader } from "../../native/V5StackHeader.ios";
import { WorkspaceSlotOptionsContext } from "../../native/v5-workspace-context";
import {
  InspectorCloseContext,
  useInspectorBarSlot,
  type InspectorBarStore,
} from "./inspector-bar-store";
import {
  useMountedInspectorPanes,
  type InspectorContent,
  type InspectorPane,
  type InspectorTabs,
} from "./inspector-panes";

// A pane without an AppBar has no bar; one with it gets the glass the workspace's screens get.
const PANE_HEADER_OPTIONS = { ...GLASS_HEADER_OPTIONS, headerShown: false };

function PaneHeader(props: { readonly store: InspectorBarStore }) {
  const options = useSyncExternalStore(props.store.subscribe, props.store.getSnapshot);
  // Its own search identity, so opening the inspector doesn't morph the sidebar's search into it.
  return (
    <V5StackHeader
      options={{ ...PANE_HEADER_OPTIONS, ...options }}
      canGoBack={false}
      searchIdentifier="inspector-search"
    />
  );
}

/**
 * The inspector's tabs in the flow under its bar. The pane below starts under them, so its scroll
 * view's automatic inset and its read header height both start at zero.
 */
function InspectorTabsBody(props: {
  readonly tabs: InspectorTabs;
  readonly selected: string;
  readonly children: ReactNode;
}) {
  const metrics = useNativeColumnLayoutMetrics();
  const below = metrics ? { ...metrics, safeArea: { ...metrics.safeArea, top: 0 } } : null;
  return (
    <View className="flex-1">
      <View
        className="border-b border-border px-3 pb-2"
        style={{ paddingTop: (metrics?.safeArea.top ?? 0) + 4 }}
      >
        <SegmentedControl
          size="compact"
          options={props.tabs.options}
          selected={props.selected}
          onSelect={props.tabs.onSelect}
        />
      </View>
      <View className="flex-1">
        <NativeColumnLayoutMetricsContext value={below}>
          <HeaderHeightContext value={0}>{props.children}</HeaderHeightContext>
        </NativeColumnLayoutMetricsContext>
      </View>
    </View>
  );
}

function PaneScreenContent(props: {
  readonly pane: InspectorPane;
  readonly resetKeys: ReadonlyArray<unknown> | undefined;
  readonly onClose: () => void;
  readonly tabs?: InspectorTabs | undefined;
}) {
  const gt = useGT();
  const { store, slot } = useInspectorBarSlot();
  const content = (
    <WorkspaceSlotOptionsContext value={slot}>
      <RenderErrorBoundary
        resetKeys={props.resetKeys}
        renderFallback={(fallback) => (
          <RenderFailureView {...fallback} title={gt`The inspector couldn't be displayed`} />
        )}
      >
        {props.pane.render()}
      </RenderErrorBoundary>
    </WorkspaceSlotOptionsContext>
  );
  return (
    <InspectorCloseContext value={props.onClose}>
      <PaneContext value="inspector">
        <PaneHeader store={store} />
        <NativeColumnContent glassCard>
          {props.tabs ? (
            <InspectorTabsBody tabs={props.tabs} selected={props.pane.key}>
              {content}
            </InspectorTabsBody>
          ) : (
            content
          )}
        </NativeColumnContent>
      </PaneContext>
    </InspectorCloseContext>
  );
}

/**
 * The inspector column's panes, each a screen of its stack like the detail column's routes.
 * Only the active one is attached, so UIKit sees one bar, one toolbar and one scroll view.
 * The inspector stays mounted without panes: Split.Host recreates its columns when it appears.
 */
export function InspectorColumnScreens(props: {
  readonly content: InspectorContent | undefined;
  readonly onClose: () => void;
  /** Drawn over the active pane. */
  readonly overlay?: ReactNode;
}) {
  const panes = useMountedInspectorPanes(props.content);
  return (
    <Split.Inspector>
      <Stack.Host>
        {panes.map((pane) => {
          const active = pane.key === props.content?.active;
          return (
            <Stack.Screen
              key={pane.key}
              screenKey={`inspector:${pane.key}`}
              activityMode={active ? "attached" : "detached"}
            >
              <PaneScreenContent
                pane={pane}
                resetKeys={props.content?.resetKeys}
                onClose={props.onClose}
                tabs={
                  props.content?.tabs?.options.some((option) => option.value === pane.key)
                    ? props.content.tabs
                    : undefined
                }
              />
              {active ? props.overlay : null}
            </Stack.Screen>
          );
        })}
      </Stack.Host>
    </Split.Inspector>
  );
}

/** The inspector's panes where it has no column: a native stack with the active one attached. */
export function InspectorPanes(props: {
  readonly content: InspectorContent | undefined;
  readonly onClose: () => void;
}) {
  const panes = useMountedInspectorPanes(props.content);
  if (panes.length === 0) return null;
  return (
    <Stack.Host>
      {panes.map((pane) => (
        <Stack.Screen
          key={pane.key}
          screenKey={`inspector:${pane.key}`}
          activityMode={pane.key === props.content?.active ? "attached" : "detached"}
        >
          <PaneScreenContent
            pane={pane}
            resetKeys={props.content?.resetKeys}
            onClose={props.onClose}
          />
        </Stack.Screen>
      ))}
    </Stack.Host>
  );
}
