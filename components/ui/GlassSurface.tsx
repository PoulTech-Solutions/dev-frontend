import { BlurView } from "expo-blur";
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform, StyleSheet, View } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";

// iOS 26+ draws Apple's Liquid Glass; some iOS 26 betas lack the API, hence the second check.
const LIQUID_GLASS = Platform.OS === "ios" && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

function useReduceTransparency() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceTransparencyEnabled().then((value) => {
      if (alive) setReduce(value);
    });
    const sub = AccessibilityInfo.addEventListener("reduceTransparencyChanged", setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/**
 * A glass background that fills its parent: Liquid Glass on iOS 26+, a frosted system blur on
 * older iOS, and a solid card when the user has turned on Reduce Transparency (Liquid Glass
 * handles that setting itself). Put it first inside a positioned parent and lay content on top.
 */
export function GlassSurface({ radius }: { radius: number }) {
  const { colors, isDark } = useAppTheme();
  const reduceTransparency = useReduceTransparency();
  const fill = { position: "absolute" as const, top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius };

  if (LIQUID_GLASS) {
    return <GlassView colorScheme={isDark ? "dark" : "light"} glassEffectStyle="regular" style={fill} />;
  }
  if (reduceTransparency || Platform.OS !== "ios") {
    return <View style={[fill, { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line }]} />;
  }
  return (
    <BlurView
      intensity={80}
      style={[
        fill,
        {
          overflow: "hidden",
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: isDark ? "rgba(255,255,255,0.18)" : "rgba(15,23,42,0.10)",
        },
      ]}
      tint={isDark ? "systemChromeMaterialDark" : "systemChromeMaterialLight"}
    />
  );
}

/** Whether `GlassSurface` brings its own shadow (Liquid Glass does; the blur fallback does not). */
export const GLASS_HAS_OWN_SHADOW = LIQUID_GLASS;
