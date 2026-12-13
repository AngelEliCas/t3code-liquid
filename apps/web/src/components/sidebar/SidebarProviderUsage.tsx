import { useAtomValue } from "@effect/atom-react";
import { refreshUsageLimits } from "@t3tools/client-runtime/state/usage";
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
import { useNavigate } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { ChevronDownIcon, GaugeIcon, RefreshCwIcon } from "lucide-react";
import { useGT, useMessages } from "gt-react";
import { useState } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useClientSettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { environmentPresentations } from "../../state/presentation";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { providerClients } from "../settings/providerDriverMeta";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useSidebarMobile } from "../ui/sidebar";
import { barColor } from "../usage/UsageLimits";

const SIDEBAR_PROVIDER_USAGE_COLLAPSED_KEY = "t3code:sidebar:provider-usage-collapsed";

function compactWindowLabel(label: string): string {
  const normalized = label.trim().toLowerCase();
  if (normalized.includes("5-hour") || normalized.includes("5 hour") || normalized === "5h") {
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

function windowFillPercent(remaining: number, showUsed: boolean): number {
  const value = usageLimitDisplayPercent(remaining, showUsed);
  return Math.max(0, Math.min(100, value));
}

function barToneColor(remaining: number, fallbackColor: string): string {
  if (remaining <= 10) return "var(--destructive)";
  if (remaining <= 25) return "var(--warning)";
  return fallbackColor;
}

function PoolWindowRow({
  window,
  color,
  now,
  showUsed,
}: {
  readonly window: LimitPoolWindow;
  readonly color: string;
  readonly now: number;
  readonly showUsed: boolean;
}) {
  const m = useMessages();
  const remaining = window.remainingPercent;
  const displayed = usageLimitDisplayPercent(remaining, showUsed);
  const fillPercent = windowFillPercent(remaining, showUsed);
  const nextReset = window.resets.find((reset) => reset.at > now);
  const resetText = nextReset ? formatDuration(nextReset.at - now, m) : null;
  const tone = barToneColor(remaining, color);

  return (
    <div className="grid grid-cols-[minmax(1.75rem,auto)_minmax(0,1fr)_auto] items-center gap-1.5 text-2xs leading-tight">
      <span className="truncate text-muted-foreground">{compactWindowLabel(window.label)}</span>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/10 dark:bg-white/10">
        <div
          className="h-full rounded-full transition-[width] duration-300 ease-out"
          style={{ width: `${fillPercent}%`, backgroundColor: tone }}
        />
      </div>
      <span
        className={cn(
          "shrink-0 tabular-nums font-medium",
          remaining <= 10
            ? "text-destructive"
            : remaining <= 25
              ? "text-warning"
              : "text-foreground/85",
        )}
      >
        {displayed}%
        {resetText ? (
          <span className="ms-1 font-normal text-muted-foreground/80">{resetText}</span>
        ) : null}
      </span>
    </div>
  );
}

function ProviderPoolRow({
  pool,
  now,
  showUsed,
  onOpenUsage,
}: {
  readonly pool: LimitPool;
  readonly now: number;
  readonly showUsed: boolean;
  readonly onOpenUsage: () => void;
}) {
  const color = barColor(pool.driver);
  const label = providerClients.get(pool.driver)?.label ?? String(pool.driver);
  const windows = displayLimitWindows(pool).slice(0, 2);
  if (windows.length === 0) return null;

  return (
    <button
      type="button"
      onClick={onOpenUsage}
      className="flex w-full cursor-pointer flex-col gap-1 rounded-lg px-2 py-1.5 text-left outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring dark:hover:bg-white/6"
    >
      <div className="flex items-center gap-1.5">
        <ProviderInstanceIcon
          driverKind={pool.driver}
          displayName={label}
          indicatorBackground="var(--sidebar)"
          className="size-3.5 shrink-0"
          iconClassName="size-3.5 text-foreground/85"
        />
        <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">{label}</span>
      </div>
      <div className="flex flex-col gap-1">
        {windows.map((window) => (
          <PoolWindowRow
            key={`${window.kind}:${window.id}`}
            window={window}
            color={color}
            now={now}
            showUsed={showUsed}
          />
        ))}
      </div>
    </button>
  );
}

export function SidebarProviderUsage() {
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const refreshProviders = useAtomCommand(serverEnvironment.refreshProviders, {
    reportFailure: false,
  });
  const showUsed = useClientSettings((settings) => settings.usageLimitsShowUsed);
  const nowMinute = useNowMinute();
  const [refreshedAt, setRefreshedAt] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const now = Math.max(Date.parse(`${nowMinute}:00Z`), refreshedAt ?? 0);
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const gt = useGT();
  const m = useMessages();
  const [collapsed, setCollapsed] = useLocalStorage(
    SIDEBAR_PROVIDER_USAGE_COLLAPSED_KEY,
    false,
    Schema.Boolean,
  );

  const pools = collectLimitPools(collectLimitAccounts(presentations), now);
  const quotaSources = collectHttpQuotaSources(presentations).filter(
    (source) => (source.quotaAccounts?.length ?? 0) > 0,
  );

  if (pools.length === 0 && quotaSources.length === 0) {
    return null;
  }

  const handleOpenUsage = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
    void navigate({ to: "/usage" });
  };

  const handleRefresh = () => {
    if (refreshing) return;
    setRefreshing(true);
    void Promise.allSettled(
      Array.from(presentations, ([environmentId, presentation]) => {
        if (presentation.connection.phase === "connected" && presentation.serverConfig !== null) {
          return refreshUsageLimits(
            environmentId,
            () =>
              refreshProviders({
                environmentId,
                input: { limitsOnly: true, fresh: true },
              }),
            false,
          );
        }
        return Promise.resolve();
      }),
    ).then(() => {
      setRefreshedAt(Date.now());
      setRefreshing(false);
    });
  };

  return (
    <section
      aria-label={gt`Active provider usage`}
      data-testid="sidebar-provider-usage"
      className="liquid-glass-card flex flex-col overflow-hidden rounded-2xl"
    >
      <div className="flex items-center justify-between gap-1 px-2.5 py-1.5">
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-expanded={!collapsed}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md text-left text-2xs font-medium tracking-wide text-muted-foreground uppercase outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <GaugeIcon className="size-3 shrink-0" aria-hidden />
          <span className="truncate">{gt`Providers`}</span>
          <span className="ms-auto tabular-nums text-muted-foreground/80">
            {pools.length + quotaSources.length}
          </span>
          <ChevronDownIcon
            aria-hidden
            className={cn(
              "size-3 shrink-0 transition-transform duration-150",
              collapsed && "-rotate-90",
            )}
          />
        </button>
        <SharedTooltipTrigger
          render={
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              aria-label={gt`Refresh provider usage`}
              className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-foreground/8 hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-50 dark:hover:bg-white/10"
            />
          }
          label={gt`Refresh provider usage`}
          side="top"
        >
          <RefreshCwIcon aria-hidden className={cn("size-3", refreshing && "animate-spin")} />
        </SharedTooltipTrigger>
      </div>
      {!collapsed ? (
        <div className="flex max-h-44 flex-col gap-0.5 overflow-y-auto px-1 pb-1.5">
          {pools.map((pool) => (
            <ProviderPoolRow
              key={pool.driver}
              pool={pool}
              now={now}
              showUsed={showUsed}
              onOpenUsage={handleOpenUsage}
            />
          ))}
          {quotaSources.map((source) => (
            <button
              key={source.key}
              type="button"
              onClick={handleOpenUsage}
              className="flex w-full cursor-pointer flex-col gap-1 rounded-lg px-2 py-1.5 text-left outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring dark:hover:bg-white/6"
            >
              <span className="truncate text-xs font-medium text-foreground">{source.label}</span>
              {source.quotaAccounts?.slice(0, 1).flatMap((account) =>
                account.windows.slice(0, 2).map((window) => {
                  const remaining = remainingPercent(window);
                  const displayed = usageLimitDisplayPercent(remaining, showUsed);
                  const fillPercent = windowFillPercent(remaining, showUsed);
                  const resetText = formatResetsIn(window, now, m);
                  const tone = barToneColor(remaining, "var(--primary)");
                  return (
                    <div
                      key={`${account.id}:${window.id}`}
                      className="grid grid-cols-[minmax(1.75rem,auto)_minmax(0,1fr)_auto] items-center gap-1.5 text-2xs leading-tight"
                    >
                      <span className="truncate text-muted-foreground">
                        {compactWindowLabel(window.label)}
                      </span>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/10 dark:bg-white/10">
                        <div
                          className="h-full rounded-full transition-[width] duration-300 ease-out"
                          style={{ width: `${fillPercent}%`, backgroundColor: tone }}
                        />
                      </div>
                      <span className="shrink-0 tabular-nums font-medium text-foreground/85">
                        {displayed}%
                        {resetText ? (
                          <span className="ms-1 font-normal text-muted-foreground/80">
                            {resetText}
                          </span>
                        ) : null}
                      </span>
                    </div>
                  );
                }),
              )}
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
