import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";

export type StatusBannerVariant = "error" | "success" | "info";

type Props = {
  message: string;
  variant?: StatusBannerVariant;
  onDismiss?: () => void;
  style?: StyleProp<ViewStyle>;
};

const VARIANT = {
  error: {
    icon: "alert-circle-outline" as const,
    border: "#FECACA",
    background: "#FEF2F2",
    backgroundDark: "rgba(185, 28, 28, 0.18)",
    borderDark: "rgba(248, 113, 113, 0.45)",
    color: "#991B1B",
    colorDark: "#FECACA",
    iconColor: "#B91C1C",
    iconColorDark: "#F87171",
  },
  success: {
    icon: "checkmark-circle-outline" as const,
    border: "#BBF7D0",
    background: "#F0FDF4",
    backgroundDark: "rgba(22, 101, 52, 0.22)",
    borderDark: "rgba(74, 222, 128, 0.4)",
    color: "#166534",
    colorDark: "#BBF7D0",
    iconColor: "#166534",
    iconColorDark: "#4ADE80",
  },
  info: {
    icon: "information-circle-outline" as const,
    border: "#BFDBFE",
    background: "#EFF6FF",
    backgroundDark: "rgba(29, 78, 216, 0.2)",
    borderDark: "rgba(96, 165, 250, 0.45)",
    color: "#1E40AF",
    colorDark: "#BFDBFE",
    iconColor: "#2563EB",
    iconColorDark: "#60A5FA",
  },
};

/**
 * Inline status banner for API / form feedback (same family as login toast).
 * Place near the action that failed or succeeded — not a global toast.
 */
export function StatusBanner({ message, variant = "error", onDismiss, style }: Props) {
  const { isDark } = useAppTheme();
  const tone = VARIANT[variant];
  if (!message.trim()) return null;

  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          borderRadius: 12,
          borderWidth: 1,
          borderColor: isDark ? tone.borderDark : tone.border,
          backgroundColor: isDark ? tone.backgroundDark : tone.background,
          paddingHorizontal: 12,
          paddingVertical: 10,
          gap: 8,
        },
        style,
      ]}
    >
      <Ionicons
        color={isDark ? tone.iconColorDark : tone.iconColor}
        name={tone.icon}
        size={17}
      />
      <Text
        style={{
          flex: 1,
          color: isDark ? tone.colorDark : tone.color,
          fontFamily: "Poppins_400Regular",
          fontSize: 12,
          lineHeight: 18,
        }}
      >
        {message}
      </Text>
      {onDismiss ? (
        <Pressable
          accessibilityLabel="Dismiss"
          accessibilityRole="button"
          hitSlop={8}
          onPress={onDismiss}
          style={{ padding: 2 }}
        >
          <Ionicons color={isDark ? tone.iconColorDark : tone.iconColor} name="close" size={16} />
        </Pressable>
      ) : null}
    </View>
  );
}
