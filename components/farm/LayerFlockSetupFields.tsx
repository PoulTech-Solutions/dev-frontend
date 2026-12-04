import { Text, TextInput, View } from "react-native";
import { DateField } from "../ui/DateField";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useLanguage } from "../../utils/i18n";
import {
  EMPTY_LAYER_FLOCK_FORM,
  type FlockMilestoneKey,
  type LayerFlockFormState,
  setExclusiveMilestone,
} from "../../utils/layerFlockSetup";

type Props = {
  value: LayerFlockFormState;
  onChange: (next: LayerFlockFormState) => void;
  fieldStyle: object;
};

const DATE_FIELDS: { key: FlockMilestoneKey; labelKey: string }[] = [
  { key: "hatch_date", labelKey: "Hatch date" },
  { key: "grower_purchase_date", labelKey: "GPD (grower purchasing date)" },
  { key: "pullet_purchase_date", labelKey: "PPD (pullet purchase date)" },
  { key: "hen_housed_date", labelKey: "HHD (hen housed date)" },
];

export function LayerFlockSetupFields({ value, onChange, fieldStyle }: Props) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();

  const onMilestoneChange = (key: FlockMilestoneKey, iso: string) => {
    if (!iso) {
      onChange({ ...value, [key]: "" });
      return;
    }
    onChange(setExclusiveMilestone(value, key, iso));
  };

  return (
    <View style={{ gap: 6, marginTop: 4 }}>
      <Text style={{ color: colors.muted, fontFamily: "Poppins_600SemiBold", fontSize: 11, textTransform: "uppercase" }}>
        {t("Shed flock setup")}
      </Text>
      <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
        {t("Enter number of birds and exactly one date (hatch, GPD, PPD, or HHD).")}
      </Text>
      <TextInput
        keyboardType="number-pad"
        onChangeText={(birds) => onChange({ ...value, birds })}
        placeholder={t("Number of birds")}
        placeholderTextColor="#94A3B8"
        style={fieldStyle}
        value={value.birds}
      />
      {DATE_FIELDS.map(({ key, labelKey }) => (
        <DateField
          key={key}
          hint={t("Filling this clears the other dates")}
          label={t(labelKey)}
          onChangeIso={(iso) => onMilestoneChange(key, iso)}
          value={value[key]}
        />
      ))}
    </View>
  );
}

export function resetLayerFlockForm(): LayerFlockFormState {
  return { ...EMPTY_LAYER_FLOCK_FORM };
}