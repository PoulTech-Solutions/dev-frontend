import { ActivityIndicator, Text, View } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useLanguage } from "../../utils/i18n";

/** Shown while fonts load or auth hydrates — avoids a blank white web shell. */
export function AppBootScreen() {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.page,
        padding: 24,
      }}
    >
      <ActivityIndicator accessibilityLabel={t("Loading")} color={colors.primary} size="large" />
      <Text
        style={{
          marginTop: 14,
          color: colors.muted,
          fontFamily: "Poppins_500Medium",
          fontSize: 13,
        }}
      >
        {t("Loading")}
      </Text>
    </View>
  );
}