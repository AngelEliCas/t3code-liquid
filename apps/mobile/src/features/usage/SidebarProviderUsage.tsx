import { RegistryContext, useAtomValue } from "@effect/atom-react";
import {
  collectHttpQuotaSources,
  collectLimitAccounts,
  collectLimitPools,
  displayLimitWindows,
  remainingPercent,
  usageLimitDisplayPercent,
  type LimitPool,
  type LimitPoolWindow,
} from "@t3tools/shared/usageLimits";
import { formatDuration, formatResetsIn } from "@t3tools/shared/usageLimitsCopy";
import { useGT, useMessages } from "gt-react-native";
import { useContext, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";

import { ProviderIcon } from "../../components/ProviderIcon";
import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { GlassSurface } from "../../components/ui/GlassSurface";
import { useDeviceType } from "../../native/native-layout-metrics";
import { useNowMinuteMs } from "../../lib/clock";
import { cn } from "../../lib/cn";
import { usageLimitsShowUsedAtom } from "../../state/preferences";
import { environmentPresentations } from "../../state/presentation";
import { refreshEnvironmentLimits } from "./usageLimitsRefresh";
import { usageProviderKind, useProviderColors } from "./usageProviders";

function compactWindowLabel(label: string): string {
  const normalized = label.trim().toLowerCase();
  if (
    normalized.includes("5-hour") ||
    normalized.includes("5 hour") ||
    normalized === "5h" ||
    normalized.includes("session")
  ) {
    return "5h";
  }
  if (
    normalized.includes("weekly") ||
    normalized.includes("7-day") ||
    normalized.includes("7 day") ||
    normalized === "7d"
  ) {
    return "7d";
  }
  if (normalized.includes("daily") || normalized.includes("24h")) {
    return "24h";
  }
  if (normalized.includes("monthly") || normalized.includes("30d")) {
    return "30d";
  }
  return label;
}

function driverDisplayName(driver: LimitPool["driver"]): string {
  switch (driver) {
    case "claudeAgent":
      return "Claude";
    case "codex":
      return "Codex";
    case "cursor":
      return "Cursor";
    case "antigravity":
      return "Antigravity";
    case "opencode":
      return "OpenCode";
    case "kiro":
      return "Kiro";
    case "grok":
      return "Grok";
    default:
      return String(driver);
  }
}

function PoolWindowRow(props: {
  readonly window: LimitPoolWindow;
  readonly barColor: string | null;
  readonly now: number;
  readonly showUsed: boolean;
}) {
  const m = useMessages();
  const remaining = props.window.remainingPercent;
  const displayed = usageLimitDisplayPercent(remaining, props.showUsed);
  const clamped = Math.max(0, Math.min(100, displayed));
  const nextReset = props.window.resets.find((reset) => reset.at > props.now);
  const resetText = nextReset ? formatDuration(nextReset.at - props.now, m) : null;

  return (
    <View className="flex-row items-center gap-2">
      <Text className="w-8 text-3xs text-foreground-muted" numberOfLines={1}>
        {compactWindowLabel(props.window.label)}
      </Text>
      <View className="h-1.5 flex-1 flex-row overflow-hidden rounded-full bg-subtle">
        <View
          className={
            remaining <= 10
              ? "h-full rounded-full bg-red-500"
              : remaining <= 25
                ? "h-full rounded-full bg-amber-500"
                : "h-full rounded-full bg-foreground"
          }
          style={[
            { flex: clamped },
            remaining > 25 && props.barColor ? { backgroundColor: props.barColor } : null,
          ]}
        />
        <View style={{ flex: 100 - clamped }} />
      </View>
      <Text
        className={cn(
          "text-3xs font-t3-medium tabular-nums",
          remaining <= 10 ? "text-red-500" : remaining <= 25 ? "text-amber-500" : "text-foreground",
        )}
        numberOfLines={1}
      >
        {displayed}%{resetText ? ` · ${resetText}` : ""}
      </Text>
    </View>
  );
}

function ProviderPoolRow(props: {
  readonly pool: LimitPool;
  readonly now: number;
  readonly showUsed: boolean;
  readonly onOpenUsage?: (() => void) | undefined;
}) {
  const colors = useProviderColors();
  const kind = usageProviderKind(props.pool.driver);
  const barColor = kind ? colors[kind] : null;
  const windows = displayLimitWindows(props.pool).slice(0, 2);
  if (windows.length === 0) return null;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onOpenUsage}
      className="gap-1 rounded-xl px-2 py-1.5"
      style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
    >
      <View className="flex-row items-center gap-1.5">
        <ProviderIcon provider={props.pool.driver} size={14} />
        <Text className="flex-1 text-xs font-t3-semibold text-foreground" numberOfLines={1}>
          {driverDisplayName(props.pool.driver)}
        </Text>
      </View>
      <View className="gap-1">
        {windows.map((window) => (
          <PoolWindowRow
            key={`${window.kind}:${window.id}`}
            window={window}
            barColor={barColor}
            now={props.now}
            showUsed={props.showUsed}
          />
        ))}
      </View>
    </Pressable>
  );
}

export function useHasSidebarProviderUsage(): boolean {
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const nowMinuteMs = useNowMinuteMs();
  const pools = collectLimitPools(collectLimitAccounts(presentations), nowMinuteMs);
  if (pools.length > 0) return true;
  return collectHttpQuotaSources(presentations).some(
    (source) => (source.quotaAccounts?.length ?? 0) > 0,
  );
}

const MAC_CARD_STYLE = { backgroundColor: "rgba(120, 120, 128, 0.1)" };

export function SidebarProviderUsage(props: {
  readonly onOpenUsage?: (() => void) | undefined;
  readonly sidebarPane?: boolean;
  readonly bottomInset?: number;
}) {
  const registry = useContext(RegistryContext);
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const showUsed = useAtomValue(usageLimitsShowUsedAtom) === true;
  const nowMinuteMs = useNowMinuteMs();
  const [refreshedAt, setRefreshedAt] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const gt = useGT();
  const m = useMessages();
  // iPad's grey source-list sidebar takes a flat card, as on the Mac.
  const macCard = useDeviceType() === "pad" && props.sidebarPane === true;
  const now = Math.max(nowMinuteMs, refreshedAt ?? 0);

  const pools = collectLimitPools(collectLimitAccounts(presentations), now);
  const quotaSources = collectHttpQuotaSources(presentations).filter(
    (source) => (source.quotaAccounts?.length ?? 0) > 0,
  );

  if (pools.length === 0 && quotaSources.length === 0) {
    return null;
  }

  const handleRefresh = () => {
    if (refreshing || !registry) return;
    setRefreshing(true);
    void Promise.allSettled(
      Array.from(presentations, ([environmentId, presentation]) => {
        if (presentation.connection.phase === "connected" && presentation.serverConfig !== null) {
          return refreshEnvironmentLimits(registry, environmentId, { automatic: false });
        }
        return Promise.resolve();
      }),
    ).then(() => {
      setRefreshedAt(Date.now());
      setRefreshing(false);
    });
  };

  return (
    <View
      className={cn("pt-1", props.sidebarPane ? "px-2" : "px-3")}
      style={{ paddingBottom: Math.max(8, props.bottomInset ?? 8) }}
    >
      <GlassSurface
        glassEffectStyle={macCard ? "none" : "regular"}
        className={macCard ? "rounded-[10px]" : "rounded-2xl border border-border"}
        style={macCard ? MAC_CARD_STYLE : undefined}
      >
        <View className="flex-row items-center justify-between px-3 py-2">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: !collapsed }}
            onPress={() => setCollapsed((value) => !value)}
            className="flex-1 flex-row items-center gap-1.5"
            style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
          >
            <SymbolView
              name="chart.bar.xaxis"
              size={13}
              tintColorClassName="accent-foreground-muted"
              type="monochrome"
            />
            <Text className="text-3xs font-t3-semibold tracking-wider text-foreground-muted uppercase">
              {gt`Providers`}
            </Text>
            <Text className="text-3xs tabular-nums text-foreground-muted">
              {pools.length + quotaSources.length}
            </Text>
            <View className="ml-auto mr-2">
              <SymbolView
                name="chevron.down"
                size={11}
                tintColorClassName="accent-foreground-muted"
                type="monochrome"
                style={{ transform: [{ rotate: collapsed ? "-90deg" : "0deg" }] }}
              />
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={gt`Refresh provider usage`}
            disabled={refreshing}
            onPress={handleRefresh}
            className="size-6 items-center justify-center rounded-full"
            style={({ pressed }) => ({ opacity: pressed || refreshing ? 0.5 : 1 })}
          >
            {refreshing ? (
              <ActivityIndicator size="small" />
            ) : (
              <SymbolView
                name="arrow.clockwise"
                size={12}
                tintColorClassName="accent-foreground-muted"
                type="monochrome"
              />
            )}
          </Pressable>
        </View>
        {!collapsed ? (
          <ScrollView className="max-h-40 px-1 pb-2" showsVerticalScrollIndicator={false}>
            {pools.map((pool) => (
              <ProviderPoolRow
                key={pool.driver}
                pool={pool}
                now={now}
                showUsed={showUsed}
                onOpenUsage={props.onOpenUsage}
              />
            ))}
            {quotaSources.map((source) => (
              <Pressable
                key={source.key}
                accessibilityRole="button"
                onPress={props.onOpenUsage}
                className="gap-1 rounded-xl px-2 py-1.5"
                style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
              >
                <Text className="text-xs font-t3-semibold text-foreground" numberOfLines={1}>
                  {source.label}
                </Text>
                {source.quotaAccounts?.slice(0, 1).flatMap((account) =>
                  account.windows.slice(0, 2).map((window) => {
                    const remaining = remainingPercent(window);
                    const displayed = usageLimitDisplayPercent(remaining, showUsed);
                    const clamped = Math.max(0, Math.min(100, displayed));
                    const resetText = formatResetsIn(window, now, m);
                    return (
                      <View
                        key={`${account.id}:${window.id}`}
                        className="flex-row items-center gap-2"
                      >
                        <Text className="w-8 text-3xs text-foreground-muted" numberOfLines={1}>
                          {compactWindowLabel(window.label)}
                        </Text>
                        <View className="h-1.5 flex-1 flex-row overflow-hidden rounded-full bg-subtle">
                          <View
                            className="h-full rounded-full bg-foreground"
                            style={{ flex: clamped }}
                          />
                          <View style={{ flex: 100 - clamped }} />
                        </View>
                        <Text className="text-3xs font-t3-medium tabular-nums text-foreground">
                          {displayed}%{resetText ? ` · ${resetText}` : ""}
                        </Text>
                      </View>
                    );
                  }),
                )}
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
      </GlassSurface>
    </View>
  );
}
