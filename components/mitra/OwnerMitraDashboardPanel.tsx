import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";
import {
  FARM_TYPE_LABELS,
  moneyNumber,
  type MitraDashboardFarmCard,
  type MitraDashboardRecentSale,
  type MitraDashboardTotals,
} from "../../services/mitraService";
import { getApiErrorMessage } from "../../utils/apiErrors";
import { useLanguage } from "../../utils/i18n";

const REGULAR = "Poppins_400Regular";
const MEDIUM = "Poppins_500Medium";
const SEMIBOLD = "Poppins_600SemiBold";
const BOLD = "Poppins_700Bold";

const FARM_TILE_BASIS = 152;

function formatInr(amount: number, language: string) {
  return `₹${amount.toLocaleString(`${language}-IN`, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function OwnerMetricCard({
  label,
  value,
  icon,
  color,
  background,
}: {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  background: string;
}) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  return (
    <View
      style={{
        flexGrow: 1,
        flexBasis: 145,
        minHeight: 112,
        justifyContent: "space-between",
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: 18,
        backgroundColor: colors.card,
        padding: 14,
      }}
    >
      <View
        style={{
          width: 34,
          height: 34,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 11,
          backgroundColor: background,
        }}
      >
        <Ionicons color={color} name={icon} size={18} />
      </View>
      <View>
        <Text style={{ color: colors.primary, fontFamily: BOLD, fontSize: 20 }}>{value}</Text>
        <Text style={{ marginTop: 1, color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>{t(label)}</Text>
      </View>
    </View>
  );
}

function FarmTileShell({
  onPress,
  accessibilityLabel,
  children,
}: {
  onPress: () => void;
  accessibilityLabel: string;
  children: ReactNode;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      className="cursor-pointer"
      onPress={onPress}
      style={{
        flexGrow: 1,
        flexBasis: FARM_TILE_BASIS,
        maxWidth: 220,
        minHeight: 128,
        justifyContent: "space-between",
        borderWidth: 1.5,
        borderColor: colors.line,
        borderRadius: 16,
        backgroundColor: colors.card,
        padding: 12,
        gap: 10,
      }}
    >
      {children}
    </Pressable>
  );
}

function OwnerFarmCard({ farm, onPress }: { farm: MitraDashboardFarmCard; onPress: () => void }) {
  const { colors } = useAppTheme();
  const { t, language } = useLanguage();
  const location = [farm.district, farm.state].filter(Boolean).join(", ") || t("Farm");
  const income = moneyNumber(farm.income_inr);
  const typeKey = FARM_TYPE_LABELS[farm.farm_type as keyof typeof FARM_TYPE_LABELS] ?? farm.farm_type;

  return (
    <FarmTileShell
      accessibilityLabel={`${t("Open billing for")} ${farm.unit_name}`}
      onPress={onPress}
    >
      <View
        style={{
          width: 34,
          height: 34,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 11,
          backgroundColor: "#E0F2FE",
        }}
      >
        <Ionicons color="#0369A1" name="business-outline" size={18} />
      </View>
      <View style={{ gap: 2 }}>
        <Text numberOfLines={1} style={{ color: colors.primary, fontFamily: SEMIBOLD, fontSize: 13 }}>
          {farm.unit_name}
        </Text>
        <Text numberOfLines={2} style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 10, lineHeight: 14 }}>
          {location}
        </Text>
        <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>
          {t(typeKey)} · {farm.sale_count} {t("sales")}
        </Text>
      </View>
      <View>
        <Text style={{ color: colors.accent, fontFamily: BOLD, fontSize: 16 }}>{formatInr(income, language)}</Text>
        <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>{t("Income")}</Text>
      </View>
    </FarmTileShell>
  );
}

function RecentSaleRow({ sale }: { sale: MitraDashboardRecentSale }) {
  const { colors } = useAppTheme();
  const { t, language } = useLanguage();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        borderTopWidth: 1,
        borderTopColor: colors.line,
        paddingVertical: 10,
        gap: 8,
      }}
    >
      <View style={{ flex: 1.2, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: MEDIUM, fontSize: 11 }}>
          {sale.item}
        </Text>
        <Text numberOfLines={1} style={{ marginTop: 2, color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>
          {sale.buyer} · {sale.unit_name}
        </Text>
        <Text style={{ marginTop: 2, color: colors.muted, fontFamily: REGULAR, fontSize: 9 }}>
          {sale.invoice_no} · {sale.sale_date}
        </Text>
      </View>
      <Text style={{ flex: 0.7, color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>
        {String(sale.quantity)} {sale.qty_unit}
      </Text>
      <View style={{ flex: 0.9, alignItems: "flex-end" }}>
        <Text style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 11 }}>
          {formatInr(moneyNumber(sale.amount_inr), language)}
        </Text>
        {moneyNumber(sale.balance_inr) > 0 ? (
          <Text style={{ marginTop: 2, color: "#B45309", fontFamily: REGULAR, fontSize: 9 }}>
            {t("To receive")}: {formatInr(moneyNumber(sale.balance_inr), language)}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export function OwnerMitraDashboardPanel({
  totals,
  farms,
  recentSales,
  isLoading,
  isError,
  error,
}: {
  totals: MitraDashboardTotals | undefined;
  farms: MitraDashboardFarmCard[];
  recentSales: MitraDashboardRecentSale[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
}) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { t, n, language } = useLanguage();

  const openBilling = (unitId: string) => {
    router.push(`/(tabs)/(farm)/billing?unitId=${encodeURIComponent(unitId)}` as Href);
  };

  if (isLoading && !totals) {
    return (
      <View style={{ paddingVertical: 8, alignItems: "flex-start" }}>
        <ActivityIndicator color={colors.accent} />
        <Text style={{ marginTop: 8, color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
          {t("Loading your farm dashboard…")}
        </Text>
      </View>
    );
  }

  if (isError) {
    return (
      <View
        style={{
          borderWidth: 1,
          borderColor: "#FECACA",
          borderRadius: 14,
          backgroundColor: "#FEF2F2",
          padding: 14,
          gap: 6,
        }}
      >
        <Text style={{ color: "#B91C1C", fontFamily: SEMIBOLD, fontSize: 13 }}>{t("Could not load farm dashboard.")}</Text>
        <Text style={{ color: "#B91C1C", fontFamily: REGULAR, fontSize: 11, lineHeight: 17 }}>
          {getApiErrorMessage(error) ?? t("Please try again.")}
        </Text>
      </View>
    );
  }

  if (!totals) {
    return (
      <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
        {t("Add a farm unit in Farm Mitra to see totals here.")}
      </Text>
    );
  }

  const metricValue = (amount: number | string) => formatInr(moneyNumber(amount), language);

  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <OwnerMetricCard
          label="Income"
          value={metricValue(totals.income_inr)}
          icon="cash-outline"
          color="#15803D"
          background="#DCFCE7"
        />
        <OwnerMetricCard
          label="Expenses"
          value={metricValue(totals.expenses_inr)}
          icon="wallet-outline"
          color="#1D4ED8"
          background="#DBEAFE"
        />
        <OwnerMetricCard
          label="Profit"
          value={metricValue(totals.profit_inr)}
          icon="trending-up-outline"
          color="#B45309"
          background="#FEF3C7"
        />
        <OwnerMetricCard
          label="To receive"
          value={metricValue(totals.to_receive_inr)}
          icon="arrow-down-circle-outline"
          color="#0369A1"
          background="#E0F2FE"
        />
        <OwnerMetricCard
          label="To pay"
          value={metricValue(totals.to_pay_inr)}
          icon="arrow-up-circle-outline"
          color="#B91C1C"
          background="#FEE2E2"
        />
        <OwnerMetricCard
          label="farms"
          value={n(String(totals.farm_count))}
          icon="business-outline"
          color="#6B21A8"
          background="#F3E8FF"
        />
      </View>

      {farms.length ? (
        <View style={{ gap: 10 }}>
          <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
            {t("Tap a farm card to open billing for that unit.")}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {farms.map((farm) => (
              <OwnerFarmCard key={farm.unit_id} farm={farm} onPress={() => openBilling(farm.unit_id)} />
            ))}
          </View>
        </View>
      ) : (
        <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
          {t("No farm units yet — add one in Farm Mitra.")}
        </Text>
      )}

      <View
        style={{
          borderRadius: 14,
          borderWidth: 1,
          borderColor: colors.line,
          backgroundColor: colors.card,
          paddingHorizontal: 14,
          paddingVertical: 12,
        }}
      >
        <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13, marginBottom: 8 }}>{t("Recent sales")}</Text>
        {recentSales.length ? (
          <>
            <View style={{ flexDirection: "row", paddingBottom: 6 }}>
              <Text style={{ flex: 1.2, color: colors.muted, fontFamily: SEMIBOLD, fontSize: 9 }}>{t("PRODUCT")}</Text>
              <Text style={{ flex: 0.7, color: colors.muted, fontFamily: SEMIBOLD, fontSize: 9 }}>{t("SOLD")}</Text>
              <Text style={{ flex: 0.9, color: colors.muted, fontFamily: SEMIBOLD, fontSize: 9, textAlign: "right" }}>
                {t("TOTAL")}
              </Text>
            </View>
            {recentSales.slice(0, 3).map((sale) => (
              <RecentSaleRow key={sale.id} sale={sale} />
            ))}
          </>
        ) : (
          <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11 }}>{t("No sales in this period.")}</Text>
        )}
      </View>
    </View>
  );
}