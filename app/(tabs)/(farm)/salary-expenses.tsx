import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BillBookOverlaySelect } from "../../../components/mitra/BillBookOverlaySelect";
import { ExpensesTab } from "../../../components/mitra/salary/ExpensesTab";
import { SalaryTab } from "../../../components/mitra/salary/SalaryTab";
import { BOLD, Btn, Chips, SEMIBOLD } from "../../../components/mitra/salary/ui";
import { EmptyState } from "../../../components/ui/EmptyState";
import { ModuleHeader } from "../../../components/ui/ModuleHeader";
import { pageToneColor } from "../../../components/ui/SectionTitle";
import { useAppLayout } from "../../../hooks/useAppLayout";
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
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
        <View style={{ width: "100%", maxWidth: Math.min(width - 36, 900), alignSelf: "center", gap: 12 }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace("/(tabs)/dashboard")}
            style={{ minHeight: 40, flexDirection: "row", alignItems: "center", alignSelf: "flex-start" }}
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
              {farms.length > 1 ? (
                <BillBookOverlaySelect
                  label={t("Farm")}
                  onChange={setPickedFarm}
                  options={farms.map((f) => ({ id: f.id, label: f.name }))}
                  placeholder={t("Select farm")}
                  value={farm.id}
                />
              ) : null}
              <Chips
                onChange={setTab}
                options={[
                  { id: "salary", label: t("Salary") },
                  { id: "expenses", label: t("Expenses") },
                ]}
                value={tab}
              />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Btn label="‹" onPress={() => setMonth(shiftMonth(month, -1))} />
                <Text style={{ minWidth: 130, textAlign: "center", color: colors.ink, fontFamily: BOLD, fontSize: 15 }}>
                  {new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
                </Text>
                <Btn disabled={month >= thisMonth} label="›" onPress={() => setMonth(shiftMonth(month, 1))} />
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
