import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BillBookOverlaySelect } from "../../../components/mitra/BillBookOverlaySelect";
import { ExpensesTab } from "../../../components/mitra/salary/ExpensesTab";
import { SalaryTab } from "../../../components/mitra/salary/SalaryTab";
import { BOLD, GREEN, GREEN_SOFT, SEMIBOLD } from "../../../components/mitra/salary/ui";
import { EmptyState } from "../../../components/ui/EmptyState";
import { ModuleHeader } from "../../../components/ui/ModuleHeader";
import { pageToneColor } from "../../../components/ui/SectionTitle";
import { pageContentWidth, useAppLayout } from "../../../hooks/useAppLayout";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { useLiveMarketApiEnabled } from "../../../hooks/useMarketDemoMode";
import { useMitraFarms } from "../../../hooks/useMitra";
import { useAuthStore } from "../../../store/useAuthStore";
import { isoOf } from "../../../utils/salaryInput";
import { useLanguage } from "../../../utils/i18n";
import { canReadMitra, canWriteMitra } from "../../../utils/permissions";

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  return isoOf(new Date(y!, m! - 1 + by, 1)).slice(0, 7);
}

export default function SalaryExpensesScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { width } = useAppLayout();
  const wide = width >= 900;
  const { colors, isDark } = useAppTheme();
  const { t } = useLanguage();
  const user = useAuthStore((state) => state.user);
  const purchased = user?.mitraPurchased !== false;
  const canRead = canReadMitra(user?.backendRole, user?.permissions, purchased);
  const canWrite = canWriteMitra(user?.backendRole, user?.permissions, purchased);
  const live = useLiveMarketApiEnabled(user?.role !== "customer" && !user?.id?.startsWith("mock-"));
  const enabled = live && canRead;

  const farmsQuery = useMitraFarms(enabled);
  const farms = farmsQuery.data?.items ?? [];
  const [pickedFarm, setPickedFarm] = useState<string | null>(null);
  const farm = farms.find((f) => f.id === pickedFarm) ?? farms[0] ?? null;
  const thisMonth = isoOf(new Date()).slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [tab, setTab] = useState<"salary" | "expenses">("salary");

  // Sheds, salaries and expenses feed into each other, so reload them together.
  const reload = useCallback(() => {
    for (const key of ["farms", "payroll", "spend", "salary-payments", "profit", "dashboard"]) {
      void queryClient.invalidateQueries({ queryKey: ["mitra", key] });
    }
  }, [queryClient]);
  useFocusEffect(
    useCallback(() => {
      if (enabled) reload();
    }, [enabled, reload]),
  );

  return (
    <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: pageToneColor("navy", isDark, colors.page) }}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 28 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator
      >
        <View style={{ width: "100%", maxWidth: pageContentWidth(width), alignSelf: "center", gap: 14 }}>
          <Pressable
            accessibilityLabel={t("Back to dashboard")}
            accessibilityRole="button"
            className="self-start cursor-pointer"
            onPress={() => router.replace("/(tabs)/dashboard")}
            style={{ minHeight: 40, flexDirection: "row", alignItems: "center", paddingRight: 12 }}
          >
            <Ionicons color="#14532D" name="arrow-back" size={18} />
            <Text style={{ marginLeft: 7, color: "#14532D", fontFamily: SEMIBOLD, fontSize: 12 }}>{t("Back to dashboard")}</Text>
          </Pressable>
          <ModuleHeader subtitle="Pay your workers month by month and keep every farm expense in one place." title="Salary & other expenses" tone="navy" />

          {!enabled ? (
            <EmptyState description="Sign in with a poultry owner account that has Farm Mitra." icon="lock-closed-outline" title="Farm Mitra access required" />
          ) : farmsQuery.isLoading ? (
            <ActivityIndicator color={colors.primary} />
          ) : !farm ? (
            <EmptyState description="Create your farm and sheds in My Farm first." icon="home-outline" title="Add a farm first" />
          ) : (
            <>
              {/* Farm, Salary / Expenses switch and month: one toolbar card, like the Bill Book filters. */}
              <View
                style={{
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderRadius: 22,
                  backgroundColor: colors.card,
                  padding: 16,
                  gap: 14,
                  flexDirection: wide ? "row" : "column",
                  alignItems: wide ? "flex-end" : "stretch",
                }}
              >
                {farms.length > 1 ? (
                  <View style={{ flex: wide ? 1 : undefined }}>
                    <BillBookOverlaySelect
                      label={t("Farm")}
                      onChange={setPickedFarm}
                      options={farms.map((f) => ({ id: f.id, label: f.name }))}
                      placeholder={t("Select farm")}
                      value={farm.id}
                    />
                  </View>
                ) : (
                  <View style={{ flex: wide ? 1 : undefined }}>
                    <Text style={{ color: colors.muted, fontFamily: SEMIBOLD, fontSize: 11 }}>{t("Farm")}</Text>
                    <Text numberOfLines={1} style={{ marginTop: 2, color: colors.ink, fontFamily: BOLD, fontSize: 16 }}>{farm.name}</Text>
                  </View>
                )}

                <View
                  accessibilityRole="tablist"
                  style={{ flexDirection: "row", borderRadius: 14, backgroundColor: colors.cardSoft, padding: 4, borderWidth: 1, borderColor: colors.line }}
                >
                  {(
                    [
                      { id: "salary", label: t("Salary"), icon: "people-outline" },
                      { id: "expenses", label: t("Expenses"), icon: "wallet-outline" },
                    ] as const
                  ).map((option) => {
                    const active = option.id === tab;
                    return (
                      <Pressable
                        key={option.id}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: active }}
                        className="cursor-pointer"
                        onPress={() => setTab(option.id)}
                        style={{
                          flex: wide ? undefined : 1,
                          minHeight: 40,
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 6,
                          paddingHorizontal: 18,
                          borderRadius: 11,
                          backgroundColor: active ? colors.card : "transparent",
                          borderWidth: active ? 1 : 0,
                          borderColor: active ? GREEN : "transparent",
                        }}
                      >
                        <Ionicons color={active ? GREEN : colors.muted} name={option.icon} size={16} />
                        <Text style={{ color: active ? GREEN : colors.muted, fontFamily: SEMIBOLD, fontSize: 13 }}>{option.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={{ flexDirection: "row", alignItems: "center", borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.cardSoft, padding: 4 }}>
                  <Pressable
                    accessibilityLabel={t("Previous month")}
                    accessibilityRole="button"
                    className="cursor-pointer"
                    onPress={() => setMonth(shiftMonth(month, -1))}
                    style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 11 }}
                  >
                    <Ionicons color={colors.ink} name="chevron-back" size={18} />
                  </Pressable>
                  <View style={{ flex: wide ? undefined : 1, minWidth: 150, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
                    <Ionicons color={GREEN} name="calendar-outline" size={16} />
                    <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 14 }}>
                      {new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityLabel={t("Next month")}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: month >= thisMonth }}
                    className="cursor-pointer"
                    disabled={month >= thisMonth}
                    onPress={() => setMonth(shiftMonth(month, 1))}
                    style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 11, opacity: month >= thisMonth ? 0.35 : 1 }}
                  >
                    <Ionicons color={colors.ink} name="chevron-forward" size={18} />
                  </Pressable>
                  {month !== thisMonth ? (
                    <Pressable
                      accessibilityRole="button"
                      className="cursor-pointer"
                      onPress={() => setMonth(thisMonth)}
                      style={{ minHeight: 32, justifyContent: "center", marginLeft: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: GREEN_SOFT }}
                    >
                      <Text style={{ color: GREEN, fontFamily: SEMIBOLD, fontSize: 11 }}>{t("This month")}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
              {tab === "salary" ? (
                <SalaryTab key={farm.id} canWrite={canWrite} farmId={farm.id} month={month} reload={reload} sheds={farm.sheds} />
              ) : (
                <ExpensesTab key={farm.id} canWrite={canWrite} farmId={farm.id} month={month} reload={reload} sheds={farm.sheds} />
              )}
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
