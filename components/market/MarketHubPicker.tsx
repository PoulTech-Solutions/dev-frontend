import { Text, View } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useLanguage } from "../../utils/i18n";

const DEFAULT_HUB = "Pune";

/**
 * Note only on dashboard / market — no location form here.
 * Location is edited in My settings (profile).
 */
export function MarketHubNote({
  selectedZone,
  hasProfileLocation,
}: {
  selectedZone: string | null;
  /** True when profile has a saved pincode */
  hasProfileLocation: boolean;
}) {
  const { t } = useLanguage();
  const { colors } = useAppTheme();
  const hub = selectedZone?.trim() || DEFAULT_HUB;

  if (hasProfileLocation) {
    return (
      <View style={{ marginBottom: 12 }}>
        <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12, lineHeight: 18 }}>
          {t("Rates follow your profile pincode. Nearest NECC hub is chosen when your city is not on the sheet.")}{" "}
          {t("Showing")} {hub}.
        </Text>
      </View>
    );
  }

  return (
    <View
      style={{
        marginBottom: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#FCD34D",
        backgroundColor: "#FFFBEB",
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 4,
      }}
    >
      <Text style={{ color: "#78350F", fontFamily: "Poppins_700Bold", fontSize: 13 }}>
        {t("No location set")}
      </Text>
      <Text style={{ color: "#92400E", fontFamily: "Poppins_400Regular", fontSize: 12, lineHeight: 18 }}>
        {t("Rates follow your profile pincode. Nearest NECC hub is chosen when your city is not on the sheet.")}{" "}
        {t("Showing")} {hub}. {t("Set location in My settings")}
      </Text>
    </View>
  );
}

/** @deprecated Prefer MarketHubNote */
export function MarketHubPicker({
  selectedZone,
  hasProfileLocation = false,
}: {
  selectedZone: string | null;
  hasProfileLocation?: boolean;
}) {
  return <MarketHubNote selectedZone={selectedZone} hasProfileLocation={hasProfileLocation} />;
}
