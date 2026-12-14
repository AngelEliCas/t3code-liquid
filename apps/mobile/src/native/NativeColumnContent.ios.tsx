import { HeaderHeightContext } from "@react-navigation/elements";
import { use, useState, type ReactNode } from "react";
import { View, type ColorValue } from "react-native";
import { cn } from "../lib/cn";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { AmbientGlassBackdrop } from "../components/ui/AmbientGlassBackdrop";
import { GlassSurface } from "../components/ui/GlassSurface";
import { NativeColumnLayoutMetricsContext } from "./native-layout-metrics";
import type { NativeLayoutMetrics } from "../lib/reserved-regions";
import { NativeLayoutObserver } from "./NativeLayoutObserver";
import { useDeviceType } from "./native-layout-metrics";
import {
  ColumnTopAccessoryInsetContext,
  NativeWorkspaceTabActivityContext,
  WorkspaceColumnMetricsContext,
} from "./v5-workspace-context";

export function NativeColumnContent(props: {
  readonly children: ReactNode;
  readonly primary?: boolean;
  readonly glassCard?: boolean;
  readonly insetHorizontally?: boolean;
  readonly backgroundColor?: ColorValue;
  /** Shares this column's metrics across workspace tabs; see `WorkspaceColumnMetricsContext`. */
  readonly column?: string;
  /** A row pinned under the column's bar. Content below reads it as part of the bar's inset. */
  readonly topAccessory?: { readonly height: number; readonly node: ReactNode };
}) {
  const deviceType = useDeviceType();
  const tabActivity = use(NativeWorkspaceTabActivityContext);
  const shared = use(WorkspaceColumnMetricsContext);
  const [measured, setMeasured] = useState<NativeLayoutMetrics | null>(null);
  const onMetrics = (next: NativeLayoutMetrics) => {
    // A hidden tab's insets lack the bars UIKit lays out only for the selected tab.
    if (tabActivity && !tabActivity.isActive()) return;
    setMeasured(next);
    if (props.column !== undefined) shared?.publish(props.column, next);
  };
  const barMetrics =
    measured ?? (props.column === undefined ? null : (shared?.byColumn.get(props.column) ?? null));
  const accessoryHeight = props.topAccessory?.height ?? 0;
  const metrics =
    barMetrics && accessoryHeight > 0
      ? {
          ...barMetrics,
          safeArea: { ...barMetrics.safeArea, top: barMetrics.safeArea.top + accessoryHeight },
        }
      : barMetrics;
  const body = (
    <SafeAreaProvider style={{ flex: 1 }}>
      <SafeAreaView
        edges={props.insetHorizontally === false ? [] : ["left", "right"]}
        style={{ flex: 1 }}
      >
        {/* Observe the inset body. UIKit can reserve other columns in its safe area. */}
        <View style={{ flex: 1 }}>
          <NativeLayoutObserver onChange={onMetrics} />
          <NativeColumnLayoutMetricsContext value={metrics}>
            <HeaderHeightContext value={metrics?.safeArea.top ?? undefined}>
              <ColumnTopAccessoryInsetContext value={accessoryHeight}>
                {props.children}
              </ColumnTopAccessoryInsetContext>
            </HeaderHeightContext>
          </NativeColumnLayoutMetricsContext>
          {props.topAccessory && barMetrics ? (
            <View
              pointerEvents="box-none"
              style={{
                position: "absolute",
                top: barMetrics.safeArea.top,
                left: 0,
                right: 0,
                height: accessoryHeight,
              }}
            >
              {props.topAccessory.node}
            </View>
          ) : null}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
  const backgroundStyle =
    props.backgroundColor === undefined ? undefined : { backgroundColor: props.backgroundColor };
  // iPad's columns read as flat Mac panels: a grey sidebar and a lighter inspector, each behind a
  // hairline, instead of floating glass cards.
  if (deviceType === "pad" && (props.primary || props.glassCard)) {
    return (
      <View
        className={cn(
          "flex-1 border-border",
          props.primary ? "border-r bg-grouped-card" : "border-l bg-subtle",
        )}
        style={backgroundStyle}
      >
        {body}
      </View>
    );
  }
  if (props.primary || props.glassCard) {
    return (
      <View
        className="flex-1 overflow-hidden bg-screen p-2"
        style={
          props.backgroundColor === undefined
            ? undefined
            : { backgroundColor: props.backgroundColor }
        }
      >
        <AmbientGlassBackdrop />
        <GlassSurface glassEffectStyle="regular" className="flex-1" style={{ borderRadius: 24 }}>
          {body}
        </GlassSurface>
      </View>
    );
  }
  return (
    <View
      className="flex-1 bg-screen"
      style={
        props.backgroundColor === undefined ? undefined : { backgroundColor: props.backgroundColor }
      }
    >
      {body}
    </View>
  );
}
