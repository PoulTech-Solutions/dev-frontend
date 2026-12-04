import type { ReactNode } from "react";
import { View } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";
import { CARD_TONES, type CardTone } from "./SectionTitle";

export function MainCard({
  children,
  tone = "plain",
  padded = true,
  compact = false,
  style,
}: {
  children: ReactNode;
  tone?: CardTone;
  padded?: boolean;
  /** Tighter padding / radius for dense dashboard columns. */
  compact?: boolean;
  style?: object;
}) {
  const { colors, isDark } = useAppTheme();
  const palette = CARD_TONES[tone];
  const useTint = !isDark && tone !== "plain";

  return (
    <View
      style={[
        {
          overflow: "hidden",
          borderWidth: 1,
          borderColor: isDark ? colors.line : palette.border,
          borderRadius: compact ? 14 : 18,
          backgroundColor: isDark ? colors.card : useTint ? palette.bg : colors.card,
          padding: padded ? (compact ? 10 : 14) : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
