import { useAtomValue } from "@effect/atom-react";
import {
  MOBILE_DEFAULT_STORED_LAYOUT,
  resolveSidebarRowLayout,
  withoutSidebarRowItem,
} from "@t3tools/client-runtime/thread-row-layout";
import { AsyncResult } from "effect/reactivity";
import { useMemo } from "react";

import { mobilePreferencesAtom } from "../../state/preferences";

const EMPTY_LAYOUT = {};

// iPad's sidebar is a Mac source list: one line per thread, its title and its time or status.
const MAC_SIDEBAR_DEFAULT_STORED_LAYOUT: Parameters<typeof resolveSidebarRowLayout>[1] = {
  top: ["title", "time"],
  middle: [],
  bottom: [],
  hidden: [
    "projectIcon",
    "projectName",
    "environment:wide",
    "branch:wide",
    "terminals",
    "subagents",
    "pullRequest",
    "issues",
    "agents",
  ],
};

/** The thread list card layout saved on this device, resolved against mobile's defaults. */
export function useThreadRowLayout(options?: { readonly macSidebar?: boolean }) {
  const macSidebar = options?.macSidebar === true;
  const stored = useAtomValue(mobilePreferencesAtom, (preferences) =>
    AsyncResult.isSuccess(preferences)
      ? (preferences.value.threadRowLayout ?? EMPTY_LAYOUT)
      : EMPTY_LAYOUT,
  );
  // The thread list does not track terminals, so the item never takes a line here.
  return useMemo(
    () =>
      withoutSidebarRowItem(
        resolveSidebarRowLayout(
          stored,
          macSidebar ? MAC_SIDEBAR_DEFAULT_STORED_LAYOUT : MOBILE_DEFAULT_STORED_LAYOUT,
        ),
        "terminals",
      ),
    [stored, macSidebar],
  );
}
