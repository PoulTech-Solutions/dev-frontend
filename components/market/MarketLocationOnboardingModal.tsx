import { Text, View } from "react-native";
import { FormModal } from "../ui/FormModal";
import { MarketLocationPrompt } from "./MarketLocationPrompt";
import { useLanguage } from "../../utils/i18n";

export function MarketLocationOnboardingModal({
  visible,
  onClose,
  onLater,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  onLater: () => void;
  onSaved: () => void;
}) {
  const { t } = useLanguage();

  return (
    <FormModal
      onClose={() => {
        onLater();
        onClose();
      }}
      size="large"
      title={t("Set your location")}
      visible={visible}
    >
      <View style={{ gap: 12 }}>
        <Text style={{ color: "#64748B", fontFamily: "Poppins_400Regular", fontSize: 13, lineHeight: 20 }}>
          {t("Rates follow your profile pincode. Nearest NECC hub is chosen when your city is not on the sheet.")}
        </Text>
        <MarketLocationPrompt
          mode="plain"
          onLater={() => {
            onLater();
            onClose();
          }}
          onSaved={() => {
            onSaved();
            onClose();
          }}
          showLaterAction
        />
      </View>
    </FormModal>
  );
}