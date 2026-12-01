import { Pressable, ScrollView, Text, View } from "react-native";
import type { FarmUnitType } from "../../services/mitraService";
import { useAppTheme } from "../../hooks/useAppTheme";
import { farmTypeLabelKey } from "../../utils/mitraFarmTypes";
import { useLanguage } from "../../utils/i18n";

type SelectableFarmType = {
  value: FarmUnitType;
  supportsDailyRecords?: boolean;
  supports_daily_records?: boolean;
};

type Props = {
  options: SelectableFarmType[];
  value: FarmUnitType | null;
  onChange: (next: FarmUnitType) => void;
  disabled?: boolean;
};

export function FarmUnitTypeSelect({ options, value, onChange, disabled }: Props) {
  const { colors, isDark } = useAppTheme();
  const { t } = useLanguage();

  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.muted, fontFamily: "Poppins_600SemiBold", fontSize: 11, textTransform: "uppercase" }}>
        {t("Type of farm / shed")}
        <Text style={{ color: "#B91C1C" }}> *</Text>
      </Text>
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="handled"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
      >
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <Pressable
              key={opt.value}
              accessibilityRole="button"
              accessibilityState={{ selected: active, disabled: Boolean(disabled) }}
              disabled={disabled}
              onPress={() => onChange(opt.value)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: 12,
                borderWidth: 2,
                borderColor: active ? "#15803D" : colors.line,
                backgroundColor: active ? (isDark ? "#14532D" : "#DCFCE7") : colors.cardSoft,
                opacity: disabled ? 0.6 : 1,
              }}
            >
              <Text
                style={{
                  color: active ? "#14532D" : colors.ink,
                  fontFamily: active ? "Poppins_700Bold" : "Poppins_500Medium",
                  fontSize: 12,
                }}
              >
                {t(farmTypeLabelKey(opt.value))}
              </Text>
              {!(opt.supportsDailyRecords ?? opt.supports_daily_records ?? true) ? (
                <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
                  {t("Batch mode")}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}