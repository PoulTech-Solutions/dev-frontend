import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { DateField } from "../ui/DateField";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useLanguage } from "../../utils/i18n";
import {
  EMPTY_LAYER_FLOCK_FORM,
  FLOCK_MILESTONE_OPTIONS,
  type FlockMilestoneKey,
  type LayerFlockFormState,
} from "../../utils/layerFlockSetup";

type Props = {
  value: LayerFlockFormState;
  onChange: (next: LayerFlockFormState) => void;
  fieldStyle: object;
};

export function LayerFlockSetupFields({ value, onChange, fieldStyle }: Props) {
  const { colors, isDark } = useAppTheme();
  const { t } = useLanguage();

  const selectMilestone = (key: FlockMilestoneKey) => {
    onChange({ ...value, milestone: key });
  };

  return (
    <View style={{ gap: 6, marginTop: 4 }}>
      <Text style={{ color: colors.muted, fontFamily: "Poppins_600SemiBold", fontSize: 11, textTransform: "uppercase" }}>
        {t("Shed flock setup")}
      </Text>
      <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
        {t("Enter number of birds, one date, and which date it is.")}
      </Text>
      <TextInput
        keyboardType="number-pad"
        onChangeText={(birds) => onChange({ ...value, birds })}
        placeholder={t("Number of birds")}
        placeholderTextColor="#94A3B8"
        style={fieldStyle}
        value={value.birds}
      />
      <Text style={{ color: colors.muted, fontFamily: "Poppins_600SemiBold", fontSize: 11, textTransform: "uppercase" }}>
        {t("Date type")}
        <Text style={{ color: "#B91C1C" }}> *</Text>
      </Text>
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="handled"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
      >
        {FLOCK_MILESTONE_OPTIONS.map((opt) => {
          const active = value.milestone === opt.key;
          return (
            <Pressable
              key={opt.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => selectMilestone(opt.key)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderRadius: 12,
                borderWidth: 2,
                borderColor: active ? "#15803D" : colors.line,
                backgroundColor: active ? (isDark ? "#14532D" : "#DCFCE7") : colors.cardSoft,
              }}
            >
              <Text
                style={{
                  color: active ? "#14532D" : colors.ink,
                  fontFamily: active ? "Poppins_700Bold" : "Poppins_500Medium",
                  fontSize: 12,
                }}
              >
                {t(opt.labelKey)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <DateField
        label={t("Date (DD/MM/YYYY)")}
        onChangeIso={(iso) => onChange({ ...value, date: iso })}
        value={value.date}
      />
    </View>
  );
}

export function resetLayerFlockForm(): LayerFlockFormState {
  return { ...EMPTY_LAYER_FLOCK_FORM };
}
