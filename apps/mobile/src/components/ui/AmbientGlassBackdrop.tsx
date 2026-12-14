import { StyleSheet, View } from "react-native";

import { useAppearancePreferences } from "../../features/settings/appearance/AppearancePreferencesProvider";

/** Static ambient tint behind Liquid Glass panels so refraction has subtle depth. */
export function AmbientGlassBackdrop() {
  const { themeAppearance } = useAppearancePreferences();
  const isDark = themeAppearance === "dark";
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View
        style={{
          position: "absolute",
          top: -80,
          left: -60,
          width: 260,
          height: 260,
          borderRadius: 130,
          backgroundColor: isDark ? "rgba(56, 189, 248, 0.08)" : "rgba(56, 189, 248, 0.12)",
        }}
      />
      <View
        style={{
          position: "absolute",
          bottom: -90,
          right: -70,
          width: 280,
          height: 280,
          borderRadius: 140,
          backgroundColor: isDark ? "rgba(139, 92, 246, 0.07)" : "rgba(99, 102, 241, 0.09)",
        }}
      />
    </View>
  );
}
