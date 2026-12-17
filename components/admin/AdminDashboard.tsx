import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAdminDemoStore, type AdminDemoFarm, type AdminDemoRate } from "../../store/useAdminDemoStore";
import { useAuthStore } from "../../store/useAuthStore";
import {
  canListDirectory,
  canManageMarketRates,
  canManageStaff,
  canReadAdminMitraDashboard,
  canReadBillingSubscribers,
  isInternalAccount,
} from "../../utils/permissions";
import { InternalUsersPanel } from "./InternalUsersPanel";
import { StaffTaskPanel, StaffTaskTotalsCard } from "./StaffTaskPanel";
import { PlatformBillingAdminPanel } from "./PlatformBillingAdminPanel";
import { PoultryRateAdminPanel } from "./PoultryRateAdminPanel";
import { RawMaterialRatePanel } from "./RawMaterialRatePanel";
import { useAdminMitraDashboard } from "../../hooks/useAdminDashboard";
import { useAdminUsers } from "../../hooks/useAdminUsers";
import { pageContentWidth, useAppLayout } from "../../hooks/useAppLayout";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useLanguage } from "../../utils/i18n";
import { StatusBanner } from "../ui/StatusBanner";
import { formatApiUserMessage } from "../../utils/apiErrors";
import type { AdminDashboardFarmCard } from "../../services/adminService";

const REGULAR = "Poppins_400Regular";
const MEDIUM = "Poppins_500Medium";
const SEMIBOLD = "Poppins_600SemiBold";
const BOLD = "Poppins_700Bold";

function formatCurrency(value: number) {
  return `₹${value.toLocaleString("en-IN")}`;
}

function moneyValue(value: number | string | null | undefined) {
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) ? amount : 0;
}

function DemoNotice() {
  const { t } = useLanguage();
  const { isDark } = useAppTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        borderWidth: 1,
        borderColor: isDark ? "#92400E" : "#FDE68A",
        borderRadius: 14,
        backgroundColor: isDark ? "#422006" : "#FFFBEB",
        padding: 12,
      }}
    >
      <Ionicons color={isDark ? "#FCD34D" : "#A16207"} name="information-circle-outline" size={18} />
      <Text style={{ flex: 1, marginLeft: 8, color: isDark ? "#FDE68A" : "#854D0E", fontFamily: REGULAR, fontSize: 11, lineHeight: 17 }}>
        {t("Demo workspace: farm reports and rates below are sample data. Rate edits are temporary and are not sent to a backend.")}
      </Text>
    </View>
  );
}

function MetricCard({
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
      <View style={{ width: 34, height: 34, alignItems: "center", justifyContent: "center", borderRadius: 11, backgroundColor: background }}>
        <Ionicons color={color} name={icon} size={18} />
      </View>
      <View>
        <Text style={{ color: colors.primary, fontFamily: BOLD, fontSize: 20 }}>{value}</Text>
        <Text style={{ marginTop: 1, color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>{t(label)}</Text>
      </View>
    </View>
  );
}

function CollapsibleSection({
  title,
  subtitle,
  trailing,
  defaultOpen = true,
  flush = false,
  scrollMaxHeight,
  children,
}: {
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  defaultOpen?: boolean;
  /** Skip the top margin when the section sits in a side-by-side row. */
  flush?: boolean;
  /** Cap the body and scroll inside so a long list does not stretch the neighbour card. */
  scrollMaxHeight?: number;
  children: ReactNode;
}) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const [open, setOpen] = useState(defaultOpen);

  return (
    <View
      style={{
        marginTop: flush ? 0 : 26,
        flexGrow: flush ? 1 : undefined,
        flexShrink: flush ? 1 : undefined,
        flexBasis: flush ? 0 : undefined,
        alignSelf: flush ? "flex-start" : undefined,
        minWidth: flush ? 0 : undefined,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: 16,
        backgroundColor: colors.cardSoft,
        padding: 16,
      }}
    >
      <View style={{ marginBottom: open ? 14 : 0, flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${t(open ? "Collapse" : "Expand")} ${t(title)}`}
          onPress={() => setOpen((current) => !current)}
          style={{ flex: 1, minWidth: 0 }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingRight: 4 }}>
            <Text style={{ flexShrink: 1, color: colors.primary, fontFamily: BOLD, fontSize: 18 }}>{t(title)}</Text>
            <Ionicons color={colors.muted} name={open ? "chevron-up" : "chevron-down"} size={18} />
          </View>
          {subtitle ? (
            <Text style={{ marginTop: 4, color: colors.muted, fontFamily: REGULAR, fontSize: 12, lineHeight: 18 }}>
              {t(subtitle)}
            </Text>
          ) : null}
        </Pressable>
        {trailing ?? null}
      </View>
      {open ? (
        scrollMaxHeight ? (
          <ScrollView
            nestedScrollEnabled
            showsVerticalScrollIndicator
            style={{ maxHeight: scrollMaxHeight }}
          >
            {children}
          </ScrollView>
        ) : (
          children
        )
      ) : null}
    </View>
  );
}

function RateEditor({
  rate,
  onSave,
}: {
  rate: AdminDemoRate;
  onSave: (id: string, value: string) => void;
}) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const [draft, setDraft] = useState(rate.value);
  const [saved, setSaved] = useState(false);

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: 15,
        backgroundColor: colors.card,
        padding: 12,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>{t(rate.title)}</Text>
        <Text style={{ marginTop: 2, color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>
          {t(rate.unit)} · {t("Previous")} ₹{rate.previousValue}
        </Text>
      </View>
      <Text style={{ marginRight: 5, color: colors.ink, fontFamily: MEDIUM, fontSize: 13 }}>₹</Text>
      <TextInput
        accessibilityLabel={`${t(rate.title)} ${t("demo rate in rupees")}`}
        keyboardType="decimal-pad"
        onChangeText={(value) => {
          setDraft(value.replace(/[^\d.]/g, ""));
          setSaved(false);
        }}
        style={{
          width: 78,
          height: 42,
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: 11,
          backgroundColor: colors.cardSoft,
          paddingHorizontal: 10,
          color: colors.ink,
          fontFamily: SEMIBOLD,
          fontSize: 13,
        }}
        value={draft}
      />
      <Pressable
        accessibilityLabel={`${t("Save")} ${t(rate.title)} ${t("demo rate")}`}
        accessibilityRole="button"
        className="cursor-pointer hover:bg-green-700"
        disabled={!draft.trim() || !Number.isFinite(Number(draft))}
        onPress={() => {
          onSave(rate.id, draft);
          setSaved(true);
        }}
        style={{
          minWidth: 56,
          height: 40,
          alignItems: "center",
          justifyContent: "center",
          marginLeft: 8,
          borderRadius: 11,
          backgroundColor: !draft.trim() || !Number.isFinite(Number(draft)) ? "#86EFAC" : colors.accent,
          paddingHorizontal: 9,
        }}
      >
        <Text style={{ color: "#FFFFFF", fontFamily: SEMIBOLD, fontSize: 10 }}>
          {t(saved ? "Saved" : "Save")}
        </Text>
      </Pressable>
    </View>
  );
}

const REPORT_TILE = 168;

function FarmTileShell({
  selected,
  onPress,
  accessibilityLabel,
  children,
}: {
  selected: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  children: ReactNode;
}) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className="cursor-pointer"
      onPress={onPress}
      style={{
        width: REPORT_TILE,
        maxWidth: "100%",
        borderWidth: 1.5,
        borderColor: selected ? "#15803D" : colors.line,
        borderRadius: 14,
        backgroundColor: selected ? "#F0FDF4" : colors.card,
        padding: 10,
        gap: 8,
      }}
    >
      {children}
    </Pressable>
  );
}

function ReportBackRow({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      className="cursor-pointer"
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 2 }}
    >
      <Ionicons color={colors.primary} name="chevron-back" size={16} />
      <Text style={{ color: colors.primary, fontFamily: SEMIBOLD, fontSize: 12 }}>{label}</Text>
    </Pressable>
  );
}

function moneySum(values: Array<number | string>) {
  return values.reduce<number>((sum, value) => sum + moneyValue(value), 0);
}

type OwnerFarmGroup = {
  ownerId: string;
  ownerEmail: string;
  ownerName: string;
  farms: Array<{
    farmId: string;
    farmName: string;
    district?: string | null;
    state?: string | null;
    sheds: AdminDashboardFarmCard[];
  }>;
};

function groupReportsByOwner(farms: AdminDashboardFarmCard[]): OwnerFarmGroup[] {
  const ownerOrder: string[] = [];
  const owners = new Map<string, OwnerFarmGroup>();

  for (const row of farms) {
    const ownerId = row.owner_user_id || row.owner_email || row.unit_id;
    let owner = owners.get(ownerId);
    if (!owner) {
      owner = {
        ownerId,
        ownerEmail: row.owner_email || "—",
        ownerName: (row.owner_name || "").trim(),
        farms: [],
      };
      owners.set(ownerId, owner);
      ownerOrder.push(ownerId);
    }

    const farmId = row.farm_id || row.unit_id;
    let farm = owner.farms.find((item) => item.farmId === farmId);
    if (!farm) {
      farm = {
        farmId,
        farmName: row.farm_name || row.unit_name,
        district: row.district,
        state: row.state,
        sheds: [],
      };
      owner.farms.push(farm);
    }
    farm.sheds.push(row);
  }

  return ownerOrder.map((id) => owners.get(id)!);
}

function DemoFarmReportPanel({ farms }: { farms: AdminDemoFarm[] }) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = farms.find((farm) => farm.id === selectedId) ?? null;
  const selectedSales = selected?.sales.reduce((sum, sale) => sum + sale.total, 0) ?? 0;

  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
        {t("Choose a farm card to view its sales under the grid.")}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {farms.map((farm) => {
          const totalSales = farm.sales.reduce((sum, sale) => sum + sale.total, 0);
          const selected = farm.id === selectedId;
          return (
            <FarmTileShell
              key={farm.id}
              selected={selected}
              accessibilityLabel={`${t(selected ? "Collapse" : "View")} ${t("sales report for")} ${farm.name}`}
              onPress={() => setSelectedId((current) => (current === farm.id ? null : farm.id))}
            >
              <View style={{ width: 34, height: 34, alignItems: "center", justifyContent: "center", borderRadius: 11, backgroundColor: "#E0F2FE" }}>
                <Ionicons color="#0369A1" name="business-outline" size={18} />
              </View>
              <View style={{ gap: 2 }}>
                <Text numberOfLines={1} style={{ color: colors.primary, fontFamily: SEMIBOLD, fontSize: 13 }}>
                  {farm.name}
                </Text>
                <Text numberOfLines={2} style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 10, lineHeight: 14 }}>
                  {farm.owner} · {farm.location}
                </Text>
              </View>
              <View>
                <Text style={{ color: colors.accent, fontFamily: BOLD, fontSize: 16 }}>{formatCurrency(totalSales)}</Text>
                <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>{t("sample sales")}</Text>
              </View>
            </FarmTileShell>
          );
        })}
      </View>

      {selected ? (
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 14,
            backgroundColor: colors.card,
            paddingHorizontal: 14,
            paddingVertical: 12,
          }}
        >
          <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13, marginBottom: 8 }}>
            {selected.name}
            <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
              {` · ${formatCurrency(selectedSales)}`}
            </Text>
          </Text>
          <View style={{ flexDirection: "row", paddingBottom: 8 }}>
            <Text style={{ flex: 1.1, color: colors.muted, fontFamily: SEMIBOLD, fontSize: 9 }}>{t("PRODUCT")}</Text>
            <Text style={{ flex: 1, color: colors.muted, fontFamily: SEMIBOLD, fontSize: 9 }}>{t("SOLD")}</Text>
            <Text style={{ flex: 1, color: colors.muted, fontFamily: SEMIBOLD, fontSize: 9, textAlign: "right" }}>{t("TOTAL")}</Text>
          </View>
          {selected.sales.map((sale) => (
            <View
              key={sale.category}
              style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 9 }}
            >
              <Text style={{ flex: 1.1, color: colors.ink, fontFamily: MEDIUM, fontSize: 10 }}>{t(sale.category)}</Text>
              <Text style={{ flex: 1, color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>
                {sale.quantity} {sale.unit}
              </Text>
              <View style={{ flex: 1, alignItems: "flex-end" }}>
                <Text style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 10 }}>{formatCurrency(sale.total)}</Text>
                <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 9 }}>
                  ₹{sale.unitPrice} / {sale.unit === "trays" ? "tray" : sale.unit === "birds" ? "bird" : "kg"}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function LiveFarmReportPanel({ farms }: { farms: AdminDashboardFarmCard[] }) {
  const { colors } = useAppTheme();
  const { t, n } = useLanguage();
  const directory = useAdminUsers();
  const directoryNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const page of directory.data?.pages ?? []) {
      for (const user of page.items) {
        const name = `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim();
        if (name) map.set(user.user_id, name);
      }
    }
    return map;
  }, [directory.data]);
  const owners = groupReportsByOwner(farms);
  const ownerTitle = (owner: OwnerFarmGroup) =>
    owner.ownerName || directoryNames.get(owner.ownerId) || owner.ownerEmail;
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [farmId, setFarmId] = useState<string | null>(null);
  const [unitId, setUnitId] = useState<string | null>(null);

  const selectedOwner = owners.find((owner) => owner.ownerId === ownerId) ?? null;
  const selectedFarm = selectedOwner?.farms.find((farm) => farm.farmId === farmId) ?? null;
  const selectedShed = selectedFarm?.sheds.find((shed) => shed.unit_id === unitId) ?? null;

  const openOwner = (nextOwnerId: string) => {
    setOwnerId(nextOwnerId);
    setFarmId(null);
    setUnitId(null);
  };
  const openFarm = (nextFarmId: string) => {
    setFarmId(nextFarmId);
    setUnitId(null);
  };
  const backToOwners = () => {
    setOwnerId(null);
    setFarmId(null);
    setUnitId(null);
  };
  const backToFarms = () => {
    setFarmId(null);
    setUnitId(null);
  };

  if (selectedOwner && selectedFarm) {
    const location = [selectedFarm.district, selectedFarm.state].filter(Boolean).join(", ");
    return (
      <View style={{ gap: 12 }}>
        <ReportBackRow label={t("Back to farms")} onPress={backToFarms} />
        <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
          {t("Tap a shed to see that shed's sales.")}
        </Text>
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 14,
            backgroundColor: colors.cardSoft,
            padding: 12,
            gap: 10,
          }}
        >
          <View style={{ gap: 2 }}>
            <Text style={{ color: colors.primary, fontFamily: BOLD, fontSize: 15 }}>{selectedFarm.farmName}</Text>
            <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11 }}>
              {ownerTitle(selectedOwner)}
              {location ? ` · ${location}` : ""}
              {` · ${n(String(selectedFarm.sheds.length))} ${t("Sheds")}`}
            </Text>
          </View>
          <ScrollView nestedScrollEnabled showsVerticalScrollIndicator style={{ maxHeight: 360, alignSelf: "stretch" }} contentContainerStyle={{ paddingBottom: 4 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, width: "100%" }}>
            {selectedFarm.sheds.map((shed) => {
              const selected = shed.unit_id === unitId;
              return (
                <FarmTileShell
                  key={shed.unit_id}
                  selected={selected}
                  accessibilityLabel={`${t(selected ? "Collapse" : "View")} ${t("sales report for")} ${selectedFarm.farmName} ${shed.unit_name}`}
                  onPress={() => setUnitId((current) => (current === shed.unit_id ? null : shed.unit_id))}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <View style={{ width: 30, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: "#E0F2FE" }}>
                      <Ionicons color="#0369A1" name="home-outline" size={15} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 13 }}>
                        {shed.unit_name}
                      </Text>
                      <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>
                        {t(shed.farm_type)} · {shed.sale_count} {t("sales")}
                      </Text>
                    </View>
                  </View>
                  <View>
                    <Text style={{ color: colors.accent, fontFamily: BOLD, fontSize: 16 }}>
                      {formatCurrency(moneyValue(shed.income_inr))}
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>{t("Income")}</Text>
                  </View>
                </FarmTileShell>
              );
            })}
          </View>
          </ScrollView>
          {selectedShed ? <ShedSalesDetail farmName={selectedFarm.farmName} selected={selectedShed} /> : null}
        </View>
      </View>
    );
  }

  if (selectedOwner) {
    return (
      <View style={{ gap: 12 }}>
        <ReportBackRow label={t("Back to farm owners")} onPress={backToOwners} />
        <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
          {t("Tap a farm to see its sheds.")}
        </Text>
        <ScrollView nestedScrollEnabled showsVerticalScrollIndicator style={{ maxHeight: 420, alignSelf: "stretch" }} contentContainerStyle={{ paddingBottom: 4 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, width: "100%" }}>
          {selectedOwner.farms.map((farm) => {
            const shedCount = farm.sheds.length;
            const income = moneySum(farm.sheds.map((shed) => shed.income_inr));
            const profit = moneySum(farm.sheds.map((shed) => shed.profit_inr));
            const location = [farm.district, farm.state].filter(Boolean).join(", ");
            return (
              <FarmTileShell
                key={farm.farmId}
                selected={false}
                accessibilityLabel={`${t("View")} ${farm.farmName}`}
                onPress={() => openFarm(farm.farmId)}
              >
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                  <View style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: "#DCFCE7" }}>
                    <Ionicons color="#15803D" name="business-outline" size={16} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text numberOfLines={1} style={{ color: colors.primary, fontFamily: BOLD, fontSize: 13 }}>
                      {farm.farmName}
                    </Text>
                    <Text numberOfLines={2} style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 10, lineHeight: 14 }}>
                      {n(String(shedCount))} {t("Sheds")}
                      {location ? ` · ${location}` : ""}
                    </Text>
                  </View>
                  <Ionicons color={colors.muted} name="chevron-forward" size={16} />
                </View>
                <View style={{ gap: 6 }}>
                  <View>
                    <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 9 }}>{t("Income")}</Text>
                    <Text style={{ color: colors.accent, fontFamily: BOLD, fontSize: 15 }}>{formatCurrency(income)}</Text>
                  </View>
                  <View>
                    <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 9 }}>{t("Profit")}</Text>
                    <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 14 }}>{formatCurrency(profit)}</Text>
                  </View>
                </View>
              </FarmTileShell>
            );
          })}
        </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
        {t("Tap a farm owner to see their farms. Tap a farm to open its sheds.")}
      </Text>
      <ScrollView nestedScrollEnabled showsVerticalScrollIndicator style={{ maxHeight: 420, alignSelf: "stretch" }} contentContainerStyle={{ paddingBottom: 4 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, width: "100%" }}>
        {owners.map((owner) => {
          const allSheds = owner.farms.flatMap((farm) => farm.sheds);
          const income = moneySum(allSheds.map((shed) => shed.income_inr));
          const expenses = moneySum(allSheds.map((shed) => shed.expenses_inr));
          const profit = moneySum(allSheds.map((shed) => shed.profit_inr));
          const toReceive = moneySum(allSheds.map((shed) => shed.to_receive_inr));
          const title = ownerTitle(owner);
          const showEmail = title !== owner.ownerEmail;
          return (
            <FarmTileShell
              key={owner.ownerId}
              selected={false}
              accessibilityLabel={`${t("View")} ${title}`}
              onPress={() => openOwner(owner.ownerId)}
            >
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                <View style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: "#E0F2FE" }}>
                  <Ionicons color="#0369A1" name="person-outline" size={16} />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={{ color: colors.muted, fontFamily: SEMIBOLD, fontSize: 9, textTransform: "uppercase" }}>
                    {t("Farm owner")}
                  </Text>
                  <Text numberOfLines={2} style={{ color: colors.primary, fontFamily: BOLD, fontSize: 13, lineHeight: 17 }}>
                    {title}
                  </Text>
                  {showEmail ? (
                    <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>
                      {owner.ownerEmail}
                    </Text>
                  ) : null}
                  <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>
                    {n(String(owner.farms.length))} {t("farms")} · {n(String(allSheds.length))} {t("Sheds")}
                  </Text>
                </View>
                <Ionicons color={colors.muted} name="chevron-forward" size={16} />
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {(
                  [
                    [t("Income"), formatCurrency(income)],
                    [t("Expenses"), formatCurrency(expenses)],
                    [t("Profit"), formatCurrency(profit)],
                    [t("To receive"), formatCurrency(toReceive)],
                  ] as const
                ).map(([label, value]) => (
                  <View
                    key={label}
                    style={{
                      width: "47%",
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: colors.line,
                      backgroundColor: colors.cardSoft,
                      paddingHorizontal: 8,
                      paddingVertical: 6,
                    }}
                  >
                    <Text style={{ color: colors.muted, fontFamily: SEMIBOLD, fontSize: 8 }}>{label}</Text>
                    <Text numberOfLines={1} style={{ marginTop: 1, color: colors.ink, fontFamily: BOLD, fontSize: 11 }}>
                      {value}
                    </Text>
                  </View>
                ))}
              </View>
            </FarmTileShell>
          );
        })}
      </View>
      </ScrollView>
    </View>
  );
}

function ShedSalesDetail({ selected, farmName }: { selected: AdminDashboardFarmCard; farmName: string }) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  return (
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 14,
            backgroundColor: colors.card,
            paddingHorizontal: 14,
            paddingVertical: 12,
            gap: 8,
          }}
        >
          <Text style={{ color: colors.ink, fontFamily: BOLD, fontSize: 13 }}>
            {farmName}
            <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
              {` · ${selected.unit_name} · ${formatCurrency(moneyValue(selected.income_inr))} ${t("Income")}`}
            </Text>
          </Text>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {(
              [
                [t("Expenses"), formatCurrency(moneyValue(selected.expenses_inr))],
                [t("Profit"), formatCurrency(moneyValue(selected.profit_inr))],
                [t("To receive"), formatCurrency(moneyValue(selected.to_receive_inr))],
              ] as const
            ).map(([label, value]) => (
              <View
                key={label}
                style={{
                  flexGrow: 1,
                  flexBasis: 100,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: colors.line,
                  backgroundColor: colors.cardSoft,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                }}
              >
                <Text style={{ color: colors.muted, fontFamily: SEMIBOLD, fontSize: 9 }}>{label}</Text>
                <Text style={{ marginTop: 2, color: colors.ink, fontFamily: BOLD, fontSize: 12 }}>{value}</Text>
              </View>
            ))}
          </View>

          <View style={{ flexDirection: "row", paddingBottom: 4, paddingTop: 4 }}>
            <Text style={{ flex: 1.2, color: colors.muted, fontFamily: SEMIBOLD, fontSize: 9 }}>{t("PRODUCT")}</Text>
            <Text style={{ flex: 1, color: colors.muted, fontFamily: SEMIBOLD, fontSize: 9 }}>{t("SOLD")}</Text>
            <Text style={{ flex: 1, color: colors.muted, fontFamily: SEMIBOLD, fontSize: 9, textAlign: "right" }}>{t("TOTAL")}</Text>
          </View>
          {selected.sales.length ? (
            selected.sales.map((sale) => (
              <View
                key={sale.id}
                style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 9 }}
              >
                <View style={{ flex: 1.2 }}>
                  <Text style={{ color: colors.ink, fontFamily: MEDIUM, fontSize: 10 }}>{sale.item}</Text>
                  <Text style={{ marginTop: 2, color: colors.muted, fontFamily: REGULAR, fontSize: 9 }}>
                    {sale.buyer} · {sale.invoice_no}
                  </Text>
                </View>
                <Text style={{ flex: 1, color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>
                  {String(sale.quantity)} {sale.qty_unit}
                </Text>
                <View style={{ flex: 1, alignItems: "flex-end" }}>
                  <Text style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 10 }}>
                    {formatCurrency(moneyValue(sale.amount_inr))}
                  </Text>
                  <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 9 }}>{sale.sale_date}</Text>
                </View>
              </View>
            ))
          ) : (
            <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11 }}>{t("No sales in this period.")}</Text>
          )}
        </View>
  );
}

export function AdminDashboard({
  demoMode,
}: {
  demoMode: boolean;
}) {
  const { width } = useAppLayout();
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const user = useAuthStore((state) => state.user);
  const farms = useAdminDemoStore((state) => state.farms);
  const rates = useAdminDemoStore((state) => state.rates);
  const updateRate = useAdminDemoStore((state) => state.updateRate);
  const canManageRates = canManageMarketRates(user?.backendRole);
  const canManagePeople = canManageStaff(user?.backendRole);
  const canSeeDirectory = canListDirectory(user?.backendRole);
  const canSeeFarmReports = canReadAdminMitraDashboard(user?.backendRole);
  const canSeeBilling = canReadBillingSubscribers(user?.backendRole, user?.permissions);
  const [addUserOpen, setAddUserOpen] = useState(false);
  const farmReportsQuery = useAdminMitraDashboard(!demoMode && canSeeFarmReports, { sales_limit: 50 });
  const contentWidth = pageContentWidth(width);
  const totalDemoSales = farms.reduce(
    (sum, farm) => sum + farm.sales.reduce((farmSum, sale) => farmSum + sale.total, 0),
    0,
  );
  const liveTotals = farmReportsQuery.data?.totals;
  const liveFarms = farmReportsQuery.data?.farms ?? [];

  return (
    <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: colors.page }}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 30 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ width: "100%", maxWidth: contentWidth, alignSelf: "center" }}>
          <View style={{ marginTop: 12, marginBottom: 16 }}>
            <Text style={{ color: colors.primary, fontFamily: BOLD, fontSize: 25 }}>{t("Admin dashboard")}</Text>
            <Text style={{ marginTop: 4, color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
              {t("Platform overview and farm performance reports.")}
            </Text>
          </View>

          {demoMode ? (
            <>
              <DemoNotice />
              <View style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                <MetricCard label={t("Registered farms (demo)")} value={String(farms.length)} icon="business-outline" color="#0369A1" background="#E0F2FE" />
                <MetricCard label={t("Sales in sample reports")} value={formatCurrency(totalDemoSales)} icon="cash-outline" color={colors.accent} background="#DCFCE7" />
                <MetricCard label={t("Rate categories")} value={String(rates.length)} icon="pricetag-outline" color="#B45309" background="#FEF3C7" />
              </View>
            </>
          ) : canSeeFarmReports && liveTotals ? (
            <View style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <MetricCard
                label="Registered farms"
                value={String(
                  liveTotals.shed_count != null
                    ? liveTotals.farm_count
                    : new Set(liveFarms.map((farm) => farm.farm_id)).size,
                )}
                icon="business-outline"
                color="#0369A1"
                background="#E0F2FE"
              />
              <MetricCard
                label="Sheds"
                value={String(liveTotals.shed_count ?? liveFarms.length)}
                icon="grid-outline"
                color="#0F766E"
                background="#CCFBF1"
              />
              <MetricCard label="Farm owners" value={String(liveTotals.owner_count)} icon="people-outline" color="#1D4ED8" background="#DBEAFE" />
              <MetricCard label="Income" value={formatCurrency(moneyValue(liveTotals.income_inr))} icon="cash-outline" color={colors.accent} background="#DCFCE7" />
              <MetricCard label="Profit" value={formatCurrency(moneyValue(liveTotals.profit_inr))} icon="trending-up-outline" color="#B45309" background="#FEF3C7" />
            </View>
          ) : null}

          {!demoMode && isInternalAccount(user?.backendRole) ? (
            <CollapsibleSection
              defaultOpen
              title={canManagePeople ? "Staff task tracker" : "My tasks"}
              subtitle={
                canManagePeople
                  ? "Search and filter the work staff have logged."
                  : "Log a call, a rate update, or any other job you just finished."
              }
              trailing={canManagePeople ? <StaffTaskTotalsCard /> : undefined}
            >
              <StaffTaskPanel showStaffName={canManagePeople} />
            </CollapsibleSection>
          ) : null}

          {canSeeDirectory && !demoMode ? (
            <CollapsibleSection
              title={canManagePeople ? "People directory" : "Farmer contacts"}
              subtitle={
                canManagePeople
                  ? "Farmers and internal accounts. Use Add user to invite staff or admin."
                  : "Read-only farmer names and emails."
              }
              trailing={
                canManagePeople ? (
                  <Pressable
                    accessibilityLabel={t("Add user")}
                    accessibilityRole="button"
                    onPress={() => setAddUserOpen(true)}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      borderRadius: 10,
                      backgroundColor: "#15803D",
                      paddingHorizontal: 12,
                      paddingVertical: 9,
                    }}
                  >
                    <Ionicons color="#fff" name="person-add-outline" size={16} />
                    <Text style={{ color: "#fff", fontFamily: SEMIBOLD, fontSize: 12 }}>{t("Add user")}</Text>
                  </Pressable>
                ) : null
              }
            >
              <InternalUsersPanel createOpen={addUserOpen} onCreateOpenChange={setAddUserOpen} />
            </CollapsibleSection>
          ) : null}

          {(() => {
            const showBilling = canSeeBilling && !demoMode;
            const beside = showBilling && width >= 860;
            return (
              <View
                style={{
                  marginTop: 26,
                  flexDirection: beside ? "row" : "column",
                  alignItems: "flex-start",
                  gap: beside ? 12 : 16,
                }}
              >
                {showBilling ? (
                  <CollapsibleSection
                    flush
                    defaultOpen={false}
                    title="Platform subscriptions"
                    subtitle="Subscribers and plans for Farm Mitra checkout (Razorpay mock or live)."
                  >
                    <PlatformBillingAdminPanel />
                  </CollapsibleSection>
                ) : null}

                <CollapsibleSection
                  flush
                  title="Market rates"
                  subtitle={
                    demoMode
                      ? "Edit the demo rates shown for each poultry category."
                      : "View live hub rates and publish culls or broiler updates."
                  }
                >
                  {demoMode ? (
                    <View style={{ gap: 9 }}>
                      {rates.map((rate) => (
                        <RateEditor key={rate.id} rate={rate} onSave={updateRate} />
                      ))}
                    </View>
                  ) : canManageRates ? (
                    <PoultryRateAdminPanel />
                  ) : (
                    <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
                      {t("You need staff permission to publish hub rates.")}
                    </Text>
                  )}
                </CollapsibleSection>
              </View>
            );
          })()}

          <CollapsibleSection
            title="Raw material rates"
            subtitle={
              canManageRates
                ? "Update ₹/kg for energy, fiber, and protein sources. Every farmer sees the same rates."
                : "Staff, admin, or super admin can update these rates."
            }
          >
            {canManageRates ? (
              <RawMaterialRatePanel />
            ) : (
              <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
                {t("You need staff permission to update raw material rates.")}
              </Text>
            )}
          </CollapsibleSection>

          <CollapsibleSection
            title="Poultry farm reports"
            subtitle={
              demoMode
                ? "Tap a farm card to review sample sold quantities and amounts."
                : "Farm owner → farm → shed. Open a card to drill down."
            }
          >
            {demoMode ? (
              <DemoFarmReportPanel farms={farms} />
            ) : !canSeeFarmReports ? (
              <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
                {t("You need admin permission to view farm reports.")}
              </Text>
            ) : farmReportsQuery.isLoading ? (
              <ActivityIndicator color={colors.accent} style={{ marginTop: 8 }} />
            ) : farmReportsQuery.isError ? (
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
                <StatusBanner
                  message={`${t("Could not load farm reports.")} ${formatApiUserMessage(farmReportsQuery.error, t, {
                    fallback: t("Please try again."),
                  })}`}
                  variant="error"
                />
              </View>
            ) : liveFarms.length ? (
              <LiveFarmReportPanel farms={liveFarms} />
            ) : (
              <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
                {t("No farm units reported yet.")}
              </Text>
            )}
          </CollapsibleSection>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
