import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import { useMemo } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";
import {
  FARM_TYPE_LABELS,
  type MitraDashboardFarmCard,
  type MitraDashboardShedCard,
  type MitraDashboardTotals,
} from "../../services/mitraService";
import { getApiErrorMessage } from "../../utils/apiErrors";
import { useLanguage } from "../../utils/i18n";

const REGULAR = "Poppins_400Regular";
const MEDIUM = "Poppins_500Medium";
const SEMIBOLD = "Poppins_600SemiBold";
const BOLD = "Poppins_700Bold";

type FarmShedGroup = {
  farmId: string;
  farmName: string;
  place: string | null;
  sheds: MitraDashboardShedCard[];
};

function StatLine({ label, value }: { label: string; value: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 6 }}>
      <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>{label}</Text>
      <Text style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 10, textAlign: "right", flexShrink: 1 }}>
        {value}
      </Text>
    </View>
  );
}

function ShedSummaryCard({ shed }: { shed: MitraDashboardShedCard }) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { t, n } = useLanguage();
  const breedKey = FARM_TYPE_LABELS[shed.breed as keyof typeof FARM_TYPE_LABELS] ?? shed.breed;
  const age =
    shed.current_age_days != null && shed.current_age_days >= 0
      ? `${n(String(shed.current_age_days))} ${t("days")}`
      : "—";
  const openDetails = () => {
    router.push(
      `/(tabs)/(farm)/shed-book?farmId=${encodeURIComponent(shed.farm_id)}&shedId=${encodeURIComponent(shed.unit_id)}` as Href,
    );
  };

  return (
    <View
      style={{
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: "42%",
        minWidth: 140,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: 12,
        backgroundColor: colors.card,
        padding: 9,
        gap: 6,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <View
          style={{
            width: 26,
            height: 26,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 8,
            backgroundColor: "#E0F2FE",
          }}
        >
          <Ionicons color="#0369A1" name="home-outline" size={14} />
        </View>
        <Text numberOfLines={1} style={{ flex: 1, color: colors.primary, fontFamily: BOLD, fontSize: 12 }}>
          {shed.shed_name}
        </Text>
      </View>

      <View style={{ gap: 3 }}>
        <StatLine label={t("Breed")} value={t(breedKey)} />
        <StatLine label={t("Flock size")} value={n(String(shed.flock_size))} />
        <StatLine label={t("Cumulative Mortality")} value={n(String(shed.cumulative_mortality))} />
        <StatLine label={t("Current Age")} value={age} />
        <StatLine
          label={t("Current Prodn")}
          value={shed.current_production > 0 ? `${n(String(shed.current_production))} ${t("eggs")}` : "—"}
        />
      </View>

      <Pressable
        accessibilityLabel={`${t("Details")} ${shed.shed_name}`}
        accessibilityRole="button"
        className="cursor-pointer"
        onPress={openDetails}
        style={{
          marginTop: 2,
          alignSelf: "flex-end",
          minHeight: 30,
          paddingHorizontal: 10,
          borderRadius: 8,
          backgroundColor: "#15803D",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ color: "#FFFFFF", fontFamily: SEMIBOLD, fontSize: 11 }}>{t("Details")}</Text>
      </Pressable>
    </View>
  );
}

function FarmGroupBlock({ group }: { group: FarmShedGroup }) {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const { t, n } = useLanguage();

  return (
    <View
      style={{
        borderRadius: 12,
        borderWidth: 1,
        borderColor: isDark ? colors.line : "#BBF7D0",
        backgroundColor: isDark ? colors.cardSoft : "#F7FEF9",
        overflow: "hidden",
      }}
    >
      <Pressable
        accessibilityLabel={`${t("Open farm")} ${group.farmName}`}
        accessibilityRole="button"
        className="cursor-pointer"
        onPress={() =>
          router.push(`/(tabs)/(farm)/records?farmId=${encodeURIComponent(group.farmId)}` as Href)
        }
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 10,
          paddingVertical: 8,
          backgroundColor: isDark ? "#14532D" : "#166534",
        }}
      >
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: 9,
            backgroundColor: "rgba(255,255,255,0.18)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons color="#FFFFFF" name="business-outline" size={15} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: "rgba(255,255,255,0.85)", fontFamily: MEDIUM, fontSize: 9 }}>
            {t("Farm")}
          </Text>
          <Text numberOfLines={1} style={{ color: "#FFFFFF", fontFamily: BOLD, fontSize: 14 }}>
            {group.farmName}
          </Text>
          <Text numberOfLines={1} style={{ marginTop: 1, color: "rgba(255,255,255,0.8)", fontFamily: REGULAR, fontSize: 10 }}>
            {n(String(group.sheds.length))} {t("Sheds")}
            {group.place ? ` · ${group.place}` : ""}
          </Text>
        </View>
        <Ionicons color="rgba(255,255,255,0.85)" name="chevron-forward" size={16} />
      </Pressable>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, padding: 8, width: "100%" }}>
        {group.sheds.map((shed) => (
          <ShedSummaryCard key={shed.unit_id} shed={shed} />
        ))}
      </View>
    </View>
  );
}

function AddFarmTile({ onPress }: { onPress: () => void }) {
  const { t } = useLanguage();
  return (
    <Pressable
      accessibilityLabel={t("Add a farm")}
      accessibilityRole="button"
      className="cursor-pointer"
      onPress={onPress}
      style={{
        flexGrow: 1,
        flexBasis: 160,
        maxWidth: 220,
        minHeight: 100,
        borderWidth: 1.5,
        borderColor: "#86EFAC",
        borderStyle: "dashed",
        borderRadius: 16,
        backgroundColor: "#F0FDF4",
        padding: 14,
        justifyContent: "center",
        alignItems: "center",
        gap: 8,
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 12,
          backgroundColor: "#DCFCE7",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons color="#15803D" name="add" size={22} />
      </View>
      <Text style={{ color: "#14532D", fontFamily: SEMIBOLD, fontSize: 13 }}>{t("Add farm")}</Text>
    </Pressable>
  );
}

function groupShedsByFarm(shedList: MitraDashboardShedCard[]): FarmShedGroup[] {
  const order: string[] = [];
  const map = new Map<string, FarmShedGroup>();
  for (const shed of shedList) {
    let group = map.get(shed.farm_id);
    if (!group) {
      group = {
        farmId: shed.farm_id,
        farmName: shed.farm_name,
        place: shed.place ?? null,
        sheds: [],
      };
      map.set(shed.farm_id, group);
      order.push(shed.farm_id);
    }
    group.sheds.push(shed);
  }
  return order.map((id) => map.get(id)!);
}

export function OwnerMitraDashboardPanel({
  totals,
  farms,
  sheds = [],
  isLoading,
  isError,
  error,
  embedded = false,
}: {
  totals: MitraDashboardTotals | undefined;
  farms: MitraDashboardFarmCard[];
  sheds?: MitraDashboardShedCard[];
  recentSales?: unknown;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  /** When true, skip the duplicate section title — parent already labels Farm records. */
  embedded?: boolean;
}) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { t, n } = useLanguage();

  const openAddFarm = () => {
    router.push("/(tabs)/(farm)/records?addFarm=1" as Href);
  };

  const shedList = useMemo(() => {
    if (sheds.length) return sheds;
    return farms.flatMap((farm) =>
      farm.primary_unit_id || farm.unit_id
        ? [
            {
              farm_id: farm.farm_id,
              farm_name: farm.farm_name,
              unit_id: (farm.primary_unit_id || farm.unit_id) as string,
              shed_name: "Shed 1",
              breed: farm.farm_type || "layer",
              flock_size: 0,
              cumulative_mortality: 0,
              current_age_days: null,
              current_production: 0,
              hatch_date: null,
              chicks_received: null,
              place: [farm.district, farm.state].filter(Boolean).join(", ") || null,
              record_days: 0,
            } satisfies MitraDashboardShedCard,
          ]
        : [],
    );
  }, [sheds, farms]);

  const farmGroups = useMemo(() => groupShedsByFarm(shedList), [shedList]);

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

  return (
    <View style={{ gap: embedded ? 8 : 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {embedded ? null : (
            <Text style={{ color: colors.primary, fontFamily: BOLD, fontSize: 15 }}>{t("Farm Mitra")}</Text>
          )}
          <Text
            style={{
              marginTop: embedded ? 0 : 2,
              color: colors.muted,
              fontFamily: MEDIUM,
              fontSize: embedded ? 10 : 11,
            }}
          >
            {n(String(totals?.farm_count ?? farmGroups.length))} {t("farms")} · {n(String(shedList.length))}{" "}
            {t("Sheds")}
          </Text>
        </View>
        <Pressable
          accessibilityLabel={t("Add a farm")}
          onPress={openAddFarm}
          style={{
            minHeight: embedded ? 30 : 36,
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            borderRadius: embedded ? 8 : 10,
            backgroundColor: "#15803D",
            paddingHorizontal: embedded ? 10 : 12,
          }}
        >
          <Ionicons color="#FFFFFF" name="add" size={embedded ? 14 : 16} />
          <Text style={{ color: "#FFFFFF", fontFamily: SEMIBOLD, fontSize: embedded ? 11 : 12 }}>{t("Add farm")}</Text>
        </Pressable>
      </View>

      {!farmGroups.length ? (
        <View style={{ gap: 10 }}>
          <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>
            {t("Add a farm to see your portfolio here.")}
          </Text>
          <AddFarmTile onPress={openAddFarm} />
        </View>
      ) : (
        <ScrollView
          nestedScrollEnabled
          showsVerticalScrollIndicator
          style={{ maxHeight: 460 }}
          contentContainerStyle={{ gap: embedded ? 8 : 12, paddingBottom: 4 }}
        >
          {farmGroups.map((group) => (
            <FarmGroupBlock key={group.farmId} group={group} />
          ))}
        </ScrollView>
      )}
    </View>
  );
}
