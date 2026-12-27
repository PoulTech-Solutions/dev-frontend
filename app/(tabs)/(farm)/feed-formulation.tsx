import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BillBookOverlaySelect } from "../../../components/mitra/BillBookOverlaySelect";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { ModuleHeader } from "../../../components/ui/ModuleHeader";
import { pageToneColor } from "../../../components/ui/SectionTitle";
import { useAppLayout } from "../../../hooks/useAppLayout";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { useLiveMarketApiEnabled } from "../../../hooks/useMarketDemoMode";
import { useMitraFarms } from "../../../hooks/useMitra";
import {
  createFeedFormula,
  deleteFeedFormula,
  fetchUnitFeedCost,
  listFeedFormulas,
  updateFeedFormula,
  type FeedFormula,
  type SheetLine,
} from "../../../services/feedFormulaService";
import { useAuthStore } from "../../../store/useAuthStore";
import { formatMitraUserMessage } from "../../../utils/apiErrors";
import {
  FIXED_RAW_MATERIALS,
  formatInr,
  formatNum,
  formulaTotals,
  payloadLines,
  rowValue,
  unnamedRows,
  type SheetRow,
} from "../../../utils/feedFormulaCalc";
import { useLanguage } from "../../../utils/i18n";
import { canReadMitra, canWriteMitra } from "../../../utils/permissions";

const REGULAR = "Poppins_400Regular";
const MEDIUM = "Poppins_500Medium";
const SEMIBOLD = "Poppins_600SemiBold";
const BOLD = "Poppins_700Bold";
const DANGER = "#B91C1C";
const AMBER = "#B45309";
/** Same accent as Bill Book and the rest of Farm Mitra. */
const GREEN = "#15803D";
const GREEN_SOFT = "#F0FDF4";

const MED_ROWS = 4;

type CostRange = "day" | "week" | "month";
const RANGE_DAYS: Record<CostRange, number> = { day: 1, week: 7, month: 30 };

const pad2 = (n: number) => String(n).padStart(2, "0");
const isoOf = (date: Date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

function isoToDisplay(iso: string) {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

function displayToIso(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, d, m, y] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  if (date.getDate() !== Number(d) || date.getMonth() !== Number(m) - 1) return null;
  return isoOf(date);
}

function maskDate(raw: string) {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function shiftIso(iso: string, days: number) {
  const [y, m, d] = iso.split("-").map(Number);
  return isoOf(new Date(y!, m! - 1, d! + days));
}

function cleanNumber(raw: string) {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  const [whole, ...rest] = cleaned.split(".");
  return rest.length ? `${whole}.${rest.join("").slice(0, 3)}` : whole!;
}

let rowSeq = 0;
const newRow = (name = "", quantity = "", rate = ""): SheetRow => ({ key: `r${++rowSeq}`, name, quantity, rate });

const fromLine = (l: SheetLine) => newRow(l.name, String(Number(l.quantity)), String(Number(l.rate_inr)));

/** The 15 standard materials in sheet order, then any extra lines saved on the formula. */
function toRawRows(lines: SheetLine[] = []): SheetRow[] {
  const extra = [...lines];
  const fixed = FIXED_RAW_MATERIALS.map(({ name, aliases = [] }) => {
    const names = [name.toLowerCase(), ...aliases];
    const at = extra.findIndex((l) => names.includes(l.name.trim().toLowerCase()));
    const line = at >= 0 ? extra.splice(at, 1)[0] : undefined;
    return {
      ...newRow(name, line ? String(Number(line.quantity)) : "", line ? String(Number(line.rate_inr)) : ""),
      fixed: true,
    };
  });
  return [...fixed, ...extra.map(fromLine)];
}

/** Saved medicines first, then blank rows up to the sheet length. */
function toMedRows(lines: SheetLine[] = []): SheetRow[] {
  const rows = lines.map(fromLine);
  while (rows.length < MED_ROWS) rows.push(newRow());
  return rows;
}

export default function FeedFormulationScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { width } = useAppLayout();
  const { colors, isDark } = useAppTheme();
  const { t } = useLanguage();
  const pageBg = pageToneColor("navy", isDark, colors.page);
  const contentWidth = Math.min(width - 36, 1120);
  const isWide = width >= 900;

  const user = useAuthStore((state) => state.user);
  const isCustomer = user?.role === "customer";
  const demoMode = Boolean(user?.id?.startsWith("mock-"));
  const mitraPurchased = user?.mitraPurchased !== false;
  const mitraRead = canReadMitra(user?.backendRole, user?.permissions, mitraPurchased);
  const mitraWrite = canWriteMitra(user?.backendRole, user?.permissions, mitraPurchased);
  const liveApi = useLiveMarketApiEnabled(!demoMode && !isCustomer);
  const enabled = liveApi && mitraRead;

  // ---- farm + shed selection -----------------------------------------------
  const farmsQuery = useMitraFarms(enabled);
  const farms = useMemo(() => farmsQuery.data?.items ?? [], [farmsQuery.data]);
  // The tab stays mounted, so reload on return: new sheds and new feed entries show at once.
  const refetchFarms = farmsQuery.refetch;
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      void refetchFarms();
      void queryClient.invalidateQueries({ queryKey: ["mitra", "feed-cost"] });
    }, [enabled, refetchFarms, queryClient]),
  );
  const [farmId, setFarmId] = useState<string | null>(null);
  const [unitId, setUnitId] = useState<string | null>(null);
  useEffect(() => {
    if (farms.length && (!farmId || !farms.some((farm) => farm.id === farmId))) setFarmId(farms[0]!.id);
  }, [farms, farmId]);
  const farm = farms.find((item) => item.id === farmId) ?? null;
  const sheds = farm?.sheds ?? [];
  useEffect(() => {
    if (sheds.length && (!unitId || !sheds.some((shed) => shed.id === unitId))) setUnitId(sheds[0]!.id);
  }, [sheds, unitId]);
  const shed = sheds.find((item) => item.id === unitId) ?? null;

  const formulasQuery = useQuery({
    queryKey: ["mitra", "feed-formulas", unitId],
    queryFn: () => listFeedFormulas(unitId!),
    enabled: enabled && Boolean(unitId),
  });
  const formulas = useMemo(() => formulasQuery.data ?? [], [formulasQuery.data]);

  // ---- formula editor (state belongs to the selected shed) ------------------
  const today = isoOf(new Date());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [effectiveFrom, setEffectiveFrom] = useState(isoToDisplay(today));
  const [rawRows, setRawRows] = useState<SheetRow[]>(() => toRawRows());
  const [medRows, setMedRows] = useState<SheetRow[]>(() => toMedRows());
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadFormula = (formula: FeedFormula | null) => {
    setEditingId(formula?.id ?? null);
    setEffectiveFrom(isoToDisplay(formula?.effective_from ?? today));
    setRawRows(toRawRows(formula?.raw_materials));
    setMedRows(toMedRows(formula?.medicines));
    setConfirmDelete(false);
    setMessage("");
  };

  // Switching shed reloads that shed's latest formula (or a blank sheet).
  useEffect(() => {
    if (!unitId || !formulasQuery.isSuccess || formulasQuery.isFetching || loadedFor === unitId) return;
    loadFormula(formulas[0] ?? null);
    setLoadedFor(unitId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId, formulasQuery.isSuccess, formulasQuery.isFetching, formulas, loadedFor]);

  const patchRow = (setter: typeof setRawRows, key: string, patch: Partial<SheetRow>) =>
    setter((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const totals = useMemo(() => formulaTotals(rawRows, medRows), [rawRows, medRows]);
  const unnamed = unnamedRows(rawRows) + unnamedRows(medRows);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["mitra", "feed-formulas", unitId] });
    void queryClient.invalidateQueries({ queryKey: ["mitra", "feed-cost", unitId] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const iso = displayToIso(effectiveFrom);
      if (!iso) throw new Error(t("Enter the formula date as dd/mm/yyyy."));
      if (unnamed > 0) throw new Error(t("Type a name for every row that has a quantity."));
      const raw_materials = payloadLines(rawRows);
      if (!raw_materials.length) throw new Error(t("Enter a quantity for at least one raw material."));
      const body = { effective_from: iso, raw_materials, medicines: payloadLines(medRows) };
      return editingId ? updateFeedFormula(unitId!, editingId, body) : createFeedFormula(unitId!, body);
    },
    onSuccess: (saved) => {
      setEditingId(saved.id);
      setRawRows(toRawRows(saved.raw_materials));
      setMedRows(toMedRows(saved.medicines));
      setMessage(t("Formula saved."));
      setMessageIsError(false);
      invalidate();
    },
    onError: (error) => {
      setMessage(error instanceof Error && !("isAxiosError" in error) ? error.message : formatMitraUserMessage(error, t));
      setMessageIsError(true);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteFeedFormula(unitId!, editingId!),
    onSuccess: () => {
      loadFormula(formulas.filter((formula) => formula.id !== editingId)[0] ?? null);
      setMessage(t("Formula deleted."));
      setMessageIsError(false);
      invalidate();
    },
    onError: (error) => {
      setMessage(formatMitraUserMessage(error, t));
      setMessageIsError(true);
    },
  });

  // ---- farm overview: every shed's feed rate, daily feeding and investment ----
  const [costDate, setCostDate] = useState(isoToDisplay(today));
  const [costRange, setCostRange] = useState<CostRange>("day");
  const costTo = displayToIso(costDate);
  const costFrom = costTo ? shiftIso(costTo, 1 - RANGE_DAYS[costRange]) : null;
  const costQueries = useQueries({
    queries: sheds.map((item) => ({
      queryKey: ["mitra", "feed-cost", item.id, costFrom, costTo],
      queryFn: () => fetchUnitFeedCost(item.id, costFrom!, costTo!),
      enabled: enabled && Boolean(costFrom && costTo),
    })),
  });
  const costsLoading = costQueries.some((q) => q.isLoading);
  const costError = costQueries.find((q) => q.isError)?.error;
  const farmFeedKg = costQueries.reduce((sum, q) => sum + Number(q.data?.feed_kg ?? 0), 0);
  const farmFeedCost = costQueries.reduce((sum, q) => sum + Number(q.data?.feed_cost_inr ?? 0), 0);
  const anyMissingFormula = costQueries.some(
    (q) => q.data && Number(q.data.feed_kg) > 0 && (q.data.days_without_formula > 0 || !q.data.feed_rate_per_kg_inr),
  );

  const selectShed = (id: string) => {
    if (id === unitId) return;
    setUnitId(id);
    setLoadedFor(null);
  };

  // ---- styles ---------------------------------------------------------------
  const card = { borderWidth: 1, borderColor: colors.line, borderRadius: 22, backgroundColor: colors.card, padding: 20 } as const;
  const field = {
    minHeight: 50,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    backgroundColor: colors.cardSoft,
    paddingHorizontal: 14,
    color: colors.ink,
    fontFamily: REGULAR,
    fontSize: 13,
  } as const;
  const cell = { ...field, minHeight: 38, borderRadius: 10, paddingHorizontal: 8, fontSize: 12 } as const;
  const numW = isWide ? 96 : 62;
  const valW = isWide ? 104 : 70;
  const headText = { color: colors.muted, fontFamily: SEMIBOLD, fontSize: 10 } as const;

  const renderTable = (
    title: string,
    rows: SheetRow[],
    setter: typeof setRawRows,
    opts: { qtyLabel: string; grams: boolean; addLabel: string; blank: () => SheetRow },
  ) => (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={{ color: colors.primary, fontFamily: SEMIBOLD, fontSize: 14 }}>{t(title)}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingBottom: 4 }}>
        <Text style={{ ...headText, width: 20 }}>{t("S.No")}</Text>
        <Text style={{ ...headText, flex: 1 }}>{t(title === "Medicines" ? "Medicine" : "Raw materials")}</Text>
        <Text style={{ ...headText, width: numW, textAlign: "right" }}>{t(opts.qtyLabel)}</Text>
        <Text style={{ ...headText, width: numW, textAlign: "right" }}>{t("Rate (Rs/kg)")}</Text>
        <Text style={{ ...headText, width: valW, textAlign: "right" }}>{t("Value")}</Text>
      </View>
      {rows.map((row, index) => {
        const value = rowValue(row, opts.grams);
        return (
          <View key={row.key} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Text style={{ width: 20, color: colors.muted, fontFamily: MEDIUM, fontSize: 11 }}>{index + 1}</Text>
            {row.fixed ? (
              <Text numberOfLines={2} style={{ flex: 1, minWidth: 0, color: colors.ink, fontFamily: MEDIUM, fontSize: 12 }}>
                {t(row.name)}
              </Text>
            ) : (
              <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 3 }}>
                <TextInput
                  accessibilityLabel={`${t(title)} ${index + 1}`}
                  editable={mitraWrite}
                  maxLength={80}
                  onChangeText={(name) => patchRow(setter, row.key, { name })}
                  placeholder={t("Type name")}
                  placeholderTextColor="#94A3B8"
                  style={{ ...cell, flex: 1, minWidth: 0 }}
                  value={row.name}
                />
                {mitraWrite ? (
                  <Pressable
                    accessibilityLabel={t("Remove row")}
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={() => setter((prev) => prev.filter((item) => item.key !== row.key))}
                  >
                    <Ionicons color={DANGER} name="close-circle-outline" size={16} />
                  </Pressable>
                ) : null}
              </View>
            )}
            <TextInput
              accessibilityLabel={`${t(opts.qtyLabel)} ${index + 1}`}
              editable={mitraWrite}
              keyboardType="decimal-pad"
              onChangeText={(quantity) => patchRow(setter, row.key, { quantity: cleanNumber(quantity) })}
              placeholder="0"
              placeholderTextColor="#94A3B8"
              style={{ ...cell, width: numW, textAlign: "right" }}
              value={row.quantity}
            />
            <TextInput
              accessibilityLabel={`${t("Rate (Rs/kg)")} ${index + 1}`}
              editable={mitraWrite}
              keyboardType="decimal-pad"
              onChangeText={(rate) => patchRow(setter, row.key, { rate: cleanNumber(rate) })}
              placeholder="0"
              placeholderTextColor="#94A3B8"
              style={{ ...cell, width: numW, textAlign: "right" }}
              value={row.rate}
            />
            <Text
              numberOfLines={1}
              style={{ width: valW, textAlign: "right", color: value > 0 ? colors.primary : colors.muted, fontFamily: SEMIBOLD, fontSize: 12 }}
            >
              {value > 0 ? formatInr(value) : "—"}
            </Text>
          </View>
        );
      })}
      {mitraWrite ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setter((prev) => [...prev, opts.blank()])}
          className="cursor-pointer"
          style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, minHeight: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card }}
        >
          <Ionicons color={GREEN} name="add-circle-outline" size={15} />
          <Text style={{ color: GREEN, fontFamily: SEMIBOLD, fontSize: 12 }}>{t(opts.addLabel)}</Text>
        </Pressable>
      ) : null}
    </View>
  );

  const summaryRows: [string, string, boolean?][] = [
    [t("Raw materials (kg)"), formatNum(totals.rawKg)],
    [t("Medicines (kg)"), formatNum(totals.medicineKg)],
    [t("Raw materials value"), formatInr(totals.rawValue)],
    [t("Medicines value"), formatInr(totals.medicineValue)],
    [t("Total kg"), formatNum(totals.totalKg)],
    [t("Total payment"), formatInr(totals.totalValue)],
  ];

  const loading = farmsQuery.isLoading || (Boolean(unitId) && formulasQuery.isLoading);

  return (
    <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: pageBg }}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 28 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ width: "100%", maxWidth: contentWidth, alignSelf: "center" }}>
          <Pressable
            accessibilityLabel={t("Back to dashboard")}
            accessibilityRole="button"
            className="mb-4 self-start cursor-pointer"
            onPress={() => router.replace("/(tabs)/dashboard")}
            style={{ minHeight: 40, flexDirection: "row", alignItems: "center", paddingRight: 12 }}
          >
            <Ionicons color="#14532D" name="arrow-back" size={18} />
            <Text style={{ marginLeft: 7, color: "#14532D", fontFamily: SEMIBOLD, fontSize: 12 }}>{t("Back to dashboard")}</Text>
          </Pressable>

          <ModuleHeader
            title="Feed formulation & feed cost"
            subtitle="Your farm and its sheds. Each shed has its own feed formula."
            tone="navy"
          />

          {isCustomer ? (
            <EmptyState
              icon="information-circle-outline"
              title="Feed formulation is for Poultry Owner accounts"
              description="Use the marketplace or services sections to explore customer options."
            />
          ) : !liveApi || !mitraRead ? (
            <EmptyState
              icon="lock-closed-outline"
              title="Farm Mitra access required"
              description="Sign in with a poultry owner account that has Farm Mitra to save feed formulas."
            />
          ) : loading ? (
            <View style={{ alignItems: "center", padding: 32 }}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : farms.length === 0 || !shed ? (
            <EmptyState
              icon="home-outline"
              title="Add a farm first"
              description="Create your farm and sheds in My Farm, then come back to enter the feed formula."
            />
          ) : (
            <View style={{ gap: 16 }}>
              {/* ---- Farm → sheds: overview of every shed, tap one to open its formula ---- */}
              <View style={{ ...card, gap: 12 }}>
                <View style={{ flexDirection: isWide ? "row" : "column", gap: 10, alignItems: isWide ? "center" : "stretch" }}>
                  <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: "#EFF6FF", alignItems: "center", justifyContent: "center" }}>
                      <Ionicons color="#1D4ED8" name="home-outline" size={20} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.muted, fontFamily: MEDIUM, fontSize: 11 }}>{t("Farm")}</Text>
                      <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: BOLD, fontSize: 16 }}>{farm?.name}</Text>
                      <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11 }}>
                        {[farm?.village_city, farm?.district].filter(Boolean).join(", ")} · {sheds.length} {t(sheds.length === 1 ? "shed" : "sheds")}
                      </Text>
                    </View>
                  </View>
                  {farms.length > 1 ? (
                    <View style={{ minWidth: isWide ? 260 : undefined }}>
                      <BillBookOverlaySelect
                        label={t("Change farm")}
                        value={farmId}
                        options={farms.map((item) => ({ id: item.id, label: item.name }))}
                        placeholder={t("Select farm")}
                        onChange={(id) => {
                          setFarmId(id);
                          setUnitId(null);
                          setLoadedFor(null);
                        }}
                      />
                    </View>
                  ) : null}
                </View>

                <View style={{ flexDirection: isWide ? "row" : "column", gap: 10, alignItems: isWide ? "flex-end" : "stretch" }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ marginBottom: 6, color: colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>
                      {costRange === "day" ? t("Date") : t("Up to date")}
                    </Text>
                    <TextInput
                      accessibilityLabel={t("Date")}
                      keyboardType="number-pad"
                      onChangeText={(value) => setCostDate(maskDate(value))}
                      placeholder="dd/mm/yyyy"
                      placeholderTextColor="#94A3B8"
                      style={field}
                      value={costDate}
                    />
                  </View>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    {(["day", "week", "month"] as CostRange[]).map((range) => {
                      const active = range === costRange;
                      return (
                        <Pressable
                          key={range}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => setCostRange(range)}
                          style={{
                            minHeight: 40,
                            justifyContent: "center",
                            paddingHorizontal: 14,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: active ? GREEN : colors.line,
                            backgroundColor: active ? GREEN_SOFT : colors.card,
                          }}
                        >
                          <Text style={{ color: active ? GREEN : colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>
                            {range === "day" ? t("Day") : range === "week" ? t("Last 7 days") : t("Last 30 days")}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {!costTo ? (
                  <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>{t("Enter the date as dd/mm/yyyy.")}</Text>
                ) : costError ? (
                  <Text style={{ color: DANGER, fontFamily: MEDIUM, fontSize: 12 }}>{formatMitraUserMessage(costError, t)}</Text>
                ) : (
                  <View>
                    <View style={{ flexDirection: "row", gap: 6, paddingBottom: 6 }}>
                      <Text style={{ ...headText, flex: 1 }}>{t("Shed")}</Text>
                      <Text style={{ ...headText, width: isWide ? 120 : 64, textAlign: "right" }}>{t("Feed rate")}</Text>
                      <Text style={{ ...headText, width: isWide ? 120 : 70, textAlign: "right" }}>
                        {costRange === "day" ? t("Daily feeding") : t("Feed given")}
                      </Text>
                      <Text style={{ ...headText, width: isWide ? 150 : 86, textAlign: "right" }}>
                        {costRange === "day" ? t("Daily investment") : t("Investment")}
                      </Text>
                    </View>
                    {sheds.map((item, index) => {
                      const data = costQueries[index]?.data;
                      const active = item.id === unitId;
                      const kg = Number(data?.feed_kg ?? 0);
                      const rs = Number(data?.feed_cost_inr ?? 0);
                      return (
                        <Pressable
                          key={item.id}
                          accessibilityLabel={`${item.name}. ${t("Open feed formula")}`}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => selectShed(item.id)}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 6,
                            paddingVertical: 10,
                            paddingHorizontal: 8,
                            marginHorizontal: -8,
                            borderRadius: 10,
                            borderTopWidth: active ? 0 : 1,
                            borderTopColor: colors.line,
                            backgroundColor: active ? GREEN_SOFT : "transparent",
                          }}
                        >
                          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
                            <Ionicons color={active ? GREEN : colors.muted} name={active ? "radio-button-on" : "radio-button-off"} size={16} />
                            <Text numberOfLines={1} style={{ flex: 1, color: active ? GREEN : colors.ink, fontFamily: active ? BOLD : MEDIUM, fontSize: 13 }}>
                              {item.name}
                            </Text>
                          </View>
                          {costQueries[index]?.isLoading ? (
                            <ActivityIndicator color={colors.primary} size="small" />
                          ) : (
                            <>
                              <Text style={{ width: isWide ? 120 : 64, textAlign: "right", color: colors.ink, fontFamily: REGULAR, fontSize: 12 }}>
                                {data?.feed_rate_per_kg_inr ? formatInr(data.feed_rate_per_kg_inr) : "—"}
                              </Text>
                              <Text style={{ width: isWide ? 120 : 70, textAlign: "right", color: colors.ink, fontFamily: REGULAR, fontSize: 12 }}>
                                {kg > 0 ? `${formatNum(kg)} kg` : "—"}
                              </Text>
                              <Text style={{ width: isWide ? 150 : 86, textAlign: "right", color: colors.primary, fontFamily: BOLD, fontSize: 13 }}>
                                {rs > 0 ? formatInr(rs) : "—"}
                              </Text>
                            </>
                          )}
                        </Pressable>
                      );
                    })}
                    <View style={{ flexDirection: "row", gap: 6, paddingVertical: 10, borderTopWidth: 2, borderTopColor: colors.line }}>
                      <Text style={{ flex: 1, color: colors.ink, fontFamily: BOLD, fontSize: 13 }}>{t("Total farm")}</Text>
                      <Text style={{ width: isWide ? 120 : 64 }} />
                      <Text style={{ width: isWide ? 120 : 70, textAlign: "right", color: colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>
                        {costsLoading ? "…" : `${formatNum(farmFeedKg)} kg`}
                      </Text>
                      <Text style={{ width: isWide ? 150 : 86, textAlign: "right", color: colors.primary, fontFamily: BOLD, fontSize: 14 }}>
                        {costsLoading ? "…" : formatInr(farmFeedCost)}
                      </Text>
                    </View>
                    <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11 }}>
                      {t("Tap a shed to see or edit its formula.")}
                    </Text>
                    {anyMissingFormula ? (
                      <Text style={{ marginTop: 4, color: AMBER, fontFamily: REGULAR, fontSize: 11 }}>
                        {t("Some feed has no cost because that shed has no formula for those dates yet.")}
                      </Text>
                    ) : null}
                  </View>
                )}
              </View>

              {/* ---- Formula sheet of the selected shed ---- */}
              <View style={{ ...card, gap: 12 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 11 }}>
                  <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: GREEN_SOFT, alignItems: "center", justifyContent: "center" }}>
                    <Ionicons color={GREEN} name="flask-outline" size={20} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: colors.primary, fontFamily: SEMIBOLD, fontSize: 14 }}>
                      {shed.name} · {t("Feed formulation & feed costing")}
                    </Text>
                    <Text style={{ marginTop: 2, color: colors.muted, fontFamily: REGULAR, fontSize: 11 }}>
                      {t("Enter raw materials and medicines. The feed cost per kg is worked out for you.")}
                    </Text>
                  </View>
                  {mitraWrite ? (
                    <Pressable
                      accessibilityLabel={t("New formula")}
                      accessibilityRole="button"
                      onPress={() => loadFormula(null)}
                      className="cursor-pointer"
                      style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 14, minHeight: 40, borderRadius: 12, borderWidth: 1, borderColor: GREEN, backgroundColor: GREEN_SOFT }}
                    >
                      <Ionicons color={GREEN} name="add" size={16} />
                      <Text style={{ color: GREEN, fontFamily: SEMIBOLD, fontSize: 12 }}>{t("New formula")}</Text>
                    </Pressable>
                  ) : null}
                </View>

                {formulas.length ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {formulas.map((formula) => {
                      const active = formula.id === editingId;
                      return (
                        <Pressable
                          key={formula.id}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => loadFormula(formula)}
                          style={{
                            borderRadius: 14,
                            borderWidth: 1,
                            borderColor: active ? GREEN : colors.line,
                            backgroundColor: active ? GREEN_SOFT : colors.card,
                            paddingHorizontal: 12,
                            paddingVertical: 7,
                          }}
                        >
                          <Text style={{ color: active ? GREEN : colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>
                            {t("From")} {isoToDisplay(formula.effective_from)}
                          </Text>
                          <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 11 }}>
                            {formatInr(formula.rate_per_kg_inr)}/kg
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}

                <View style={{ maxWidth: isWide ? 320 : undefined }}>
                  <Text style={{ marginBottom: 6, color: colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>{t("Use from date")}</Text>
                  <TextInput
                    accessibilityLabel={t("Use from date")}
                    editable={mitraWrite}
                    keyboardType="number-pad"
                    onChangeText={(value) => setEffectiveFrom(maskDate(value))}
                    placeholder="dd/mm/yyyy"
                    placeholderTextColor="#94A3B8"
                    style={field}
                    value={effectiveFrom}
                  />
                  <Text style={{ marginTop: 6, color: colors.muted, fontFamily: REGULAR, fontSize: 11 }}>
                    {t("Days from this date use this formula's rate. Older days keep the rate of the formula used then.")}
                  </Text>
                </View>

                <View style={{ flexDirection: isWide ? "row" : "column", gap: 20, alignItems: "stretch" }}>
                  {renderTable("Raw materials", rawRows, setRawRows, {
                    qtyLabel: "Quantity (kg)",
                    grams: false,
                    addLabel: "Add more",
                    blank: () => newRow(),
                  })}
                  {renderTable("Medicines", medRows, setMedRows, {
                    qtyLabel: "Quantity (gm)",
                    grams: true,
                    addLabel: "Add more",
                    blank: () => newRow(),
                  })}
                </View>

                {/* A, B, C, D, totals and feed cost per kg */}
                <View style={{ borderRadius: 18, backgroundColor: GREEN_SOFT, borderWidth: 1, borderColor: "#BBF7D0", padding: 16, gap: 8 }}>
                  {summaryRows.map(([label, value]) => (
                    <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                      <Text style={{ flex: 1, color: "#166534", fontFamily: MEDIUM, fontSize: 13 }}>{label}</Text>
                      <Text style={{ color: "#166534", fontFamily: SEMIBOLD, fontSize: 13 }}>{value}</Text>
                    </View>
                  ))}
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, borderTopWidth: 1, borderTopColor: "#BBF7D0", paddingTop: 8 }}>
                    <Text style={{ flex: 1, color: "#14532D", fontFamily: BOLD, fontSize: 14 }}>{t("Feed cost (per kg)")}</Text>
                    <Text style={{ color: "#14532D", fontFamily: BOLD, fontSize: 16 }}>{formatInr(totals.ratePerKg)} / kg</Text>
                  </View>
                </View>

                {message ? (
                  <Text style={{ color: messageIsError ? DANGER : "#15803D", fontFamily: MEDIUM, fontSize: 12 }}>{message}</Text>
                ) : null}

                {mitraWrite ? (
                  <View style={{ gap: 8 }}>
                    <Button
                      accessibilityLabel="Save formula"
                      disabled={totals.rawLines === 0 || !unitId}
                      label={editingId ? "Save changes" : "Save formula"}
                      loading={saveMutation.isPending}
                      onPress={() => saveMutation.mutate()}
                    />
                    {editingId ? (
                      <Pressable
                        accessibilityRole="button"
                        disabled={deleteMutation.isPending}
                        onPress={() => (confirmDelete ? deleteMutation.mutate() : setConfirmDelete(true))}
                        style={{ alignSelf: "center", minHeight: 36, justifyContent: "center", paddingHorizontal: 12 }}
                      >
                        <Text style={{ color: DANGER, fontFamily: SEMIBOLD, fontSize: 12 }}>
                          {confirmDelete ? t("Tap again to delete this formula") : t("Delete formula")}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </View>

            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
