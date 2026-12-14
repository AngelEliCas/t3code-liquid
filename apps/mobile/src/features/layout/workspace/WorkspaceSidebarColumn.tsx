import { useMessages } from "gt-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";

import { AmbientGlassBackdrop } from "../../../components/ui/AmbientGlassBackdrop";
import { GlassSurface } from "../../../components/ui/GlassSurface";
import { StandaloneStack } from "../nested-stacks";
import { pageRoute } from "../route-options";
import { getCompactBrandHeaderOptions } from "./brand-header-options";

/** The iOS sidebar column hosts its own stack so it gets a native bar with the brand title. */
export function WorkspaceSidebarColumn(props: {
  readonly width: number;
  readonly children: ReactNode;
}) {
  const m = useMessages();
  const options = {
    ...pageRoute(),
    ...getCompactBrandHeaderOptions({ fontSize: 18, fontWeight: "800" }, m),
  };
  return (
    <View
      testID="thread-navigation-sidebar"
      className="flex-1 overflow-hidden bg-screen p-2"
      style={{ width: props.width }}
    >
      <AmbientGlassBackdrop />
      <GlassSurface glassEffectStyle="regular" className="flex-1" style={{ borderRadius: 24 }}>
        <StandaloneStack surface="sidebar" options={options}>
          {props.children}
        </StandaloneStack>
      </GlassSurface>
    </View>
  );
}
