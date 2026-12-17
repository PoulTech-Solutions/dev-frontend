import { Text, View } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";
import { statusColors, statusLabel, type TransactionStatus } from "../../utils/billTransactions";
import { useLanguage } from "../../utils/i18n";

/** Coloured Paid / Partially paid / Pending / Cancelled pill for Bill Book transactions. */
export function TransactionStatusBadge({ status }: { status: TransactionStatus }) {
  const { isDark } = useAppTheme();
  const { t } = useLanguage();
  const tone = statusColors(status, isDark);
  return (
    <View
      accessibilityLabel={t(statusLabel(status))}
      style={{
        alignSelf: "flex-start",
        borderRadius: 999,
        borderWidth: 1,
        borderColor: tone.border,
        backgroundColor: tone.bg,
        paddingHorizontal: 10,
        paddingVertical: 3,
      }}
    >
      <Text style={{ color: tone.fg, fontFamily: "Poppins_600SemiBold", fontSize: 10 }}>{t(statusLabel(status))}</Text>
    </View>
  );
}
