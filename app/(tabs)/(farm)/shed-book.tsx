import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, BackHandler, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DateField } from "../../../components/ui/DateField";
import { FormModal } from "../../../components/ui/FormModal";
import { ModuleHeader } from "../../../components/ui/ModuleHeader";
import { pageToneColor } from "../../../components/ui/SectionTitle";
import { StatusBanner, type StatusBannerVariant } from "../../../components/ui/StatusBanner";
import { pageContentWidth, useAppLayout } from "../../../hooks/useAppLayout";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { useFloatingTabBar } from "../../../hooks/useFloatingTabBar";
import { loadFarmShed, updateShedInFarm, type SavedFarm, type SavedShed } from "../../../services/localRecords";
import {
  apiHatcheryBatchToLocal,
  hatcheryBatchToApiData,
  loadMitraFarmShed,
  removeMitraDailyEntry,
  saveMitraDailyEntry,
  saveMitraFlockSetup,
  buildExportFlockBook,
  unitToFlockBook,
} from "../../../services/mitraFarmAdapter";
import {
  createHatcheryBatch,
  deleteHatcheryBatch,
  getRecordBook,
  listHatcheryBatches,
  updateHatcheryBatch,
  type FarmUnitType,
  type FarmUnit,
  type RecordBookResponse,
} from "../../../services/mitraService";
import {
  ageDayFromHatch,
  dayRangeForWeek,
  flockBookFromRecordBook,
  mergeRecordBookMeta,
  weekNoFromAgeDay,
} from "../../../utils/recordBookApi";
import { minRecordBookAgeDay, recordBookStartAgeDay } from "../../../utils/layerFlockSetup";
import { useMitraBillingInventory } from "../../../hooks/useMitra";
import { useLiveMarketApiEnabled } from "../../../hooks/useMarketDemoMode";
import { useAuthStore } from "../../../store/useAuthStore";
import { formatApiUserMessage } from "../../../utils/apiErrors";
import { isoToSlashDate, localIsoDate } from "../../../utils/dateInput";
import {
  buildDailyRecord,
  calcEggNumbers,
  calcFeedPerBirdG,
  calcLayPercent,
  dayNumberFromHatch,
  formatNumber,
  latestFlockSize,
  carryForwardFlock,
  addRecordTargetDate,
  isPersistedDailyRecord,
  missingEntryDaysBefore,
  openingForDay,
  sortRecords,
} from "../../../utils/farmRecordCalc";
import {
  LAYER_PHASES,
  monthKeyFromDate,
  monthLabel,
  resolvePhase,
  weekFromDayNumber,
  type LayerPhaseId,
} from "../../../utils/farmRecordPhases";
import { generateFarmRecordPdf, shareFarmRecordOnWhatsApp, shareFarmRecordPdf } from "../../../utils/farmRecordPdf";
import {
  SHEET_COLORS,
  columnsForSheet,
  formatHatchDisplay,
  formatMetaCell,
  phaseBannerTitle,
  phaseMetaItems,
  summarizeGroupCells,
  weekRangeLabel,
  type SheetColumn,
} from "../../../utils/farmRecordSheet";
import {
  emptyFlockBook,
  type LayerPeriod,
  type LocalHatcheryBatch,
  type ShedDailyRecord,
  type ShedFlockBook,
} from "../../../utils/farmRecordTypes";
import {
  farmTypeRecordLabel,
  formTypeFields,
  HATCHERY_BATCH_FIELDS,
  profileDisplayCell,
  resolveDailyProfile,
  sheetColumnsForProfile,
  usesLayerPhaseSheets,
  type MitraTypeFieldDef,
} from "../../../utils/mitraDailyProfiles";
import { useLanguage } from "../../../utils/i18n";

type CollapseMode = "week" | "month";

function Field({
  label,
  value,
  onChangeText,
  keyboardType = "default",
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: "default" | "numeric" | "decimal-pad";
  placeholder?: string;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={{ marginBottom: 6, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11, textTransform: "uppercase" }}>
        {label}
      </Text>
      <TextInput
        keyboardType={keyboardType}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={{
          minHeight: 44,
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: 10,
          backgroundColor: colors.card,
          paddingHorizontal: 12,
          color: colors.ink,
          fontFamily: "Poppins_500Medium",
          fontSize: 13,
        }}
        value={value}
      />
    </View>
  );
}

function GridCell({
  children,
  width,
  header = false,
  align = "left",
  background,
  color,
  flex,
}: {
  children: string;
  width?: number;
  header?: boolean;
  align?: "left" | "right" | "center";
  background: string;
  color?: string;
  flex?: number;
}) {
  return (
    <View
      style={{
        width,
        flex,
        borderRightWidth: 1,
        borderRightColor: SHEET_COLORS.grid,
        backgroundColor: background,
        paddingHorizontal: 5,
        paddingVertical: 7,
        justifyContent: "center",
        minHeight: header ? 40 : 34,
      }}
    >
      <Text
        numberOfLines={header ? 2 : 3}
        style={{
          color: color ?? (header ? SHEET_COLORS.headerText : SHEET_COLORS.ink),
          fontFamily: header ? "Poppins_700Bold" : "Poppins_500Medium",
          fontSize: header ? 9 : 10,
          textAlign: align,
        }}
      >
        {children}
      </Text>
    </View>
  );
}

export default function ShedBookScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ farmId?: string; shedId?: string }>();
  const { width, sidebarVisible } = useAppLayout();
  const { colors, isDark } = useAppTheme();
  const { contentInset } = useFloatingTabBar();
  const pageBg = pageToneColor("green", isDark, colors.page);
  const { t, n } = useLanguage();
  const userId = useAuthStore((state) => state.user?.id);
  const liveApi = useLiveMarketApiEnabled();
  const queryClient = useQueryClient();
  // Live Mitra: shedId is the unit id; farmId is the parent farm.
  const unitId = params.shedId || params.farmId || "";
  const billingInventory = useMitraBillingInventory(liveApi ? unitId : null);
  const [farm, setFarm] = useState<SavedFarm | null>(null);
  const [shed, setShed] = useState<SavedShed | null>(null);
  const [entryOpen, setEntryOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [editing, setEditing] = useState<ShedDailyRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [bannerVariant, setBannerVariant] = useState<StatusBannerVariant>("error");
  const [entryGapHint, setEntryGapHint] = useState("");
  const [collapseMode, setCollapseMode] = useState<CollapseMode>("week");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  /** Whole phase sheet open/minimized (Growing 1–17, Pre-Layer 18–34, …). */
  const [sheetOpen, setSheetOpen] = useState<Record<string, boolean>>({});

  const [period, setPeriod] = useState<LayerPeriod>("growing");
  const [date, setDate] = useState(localIsoDate());
  const [flockSize, setFlockSize] = useState("");
  const [mortality, setMortality] = useState("0");
  const [feedKg, setFeedKg] = useState("");
  const [eggTrays, setEggTrays] = useState("");
  const [eggNumbers, setEggNumbers] = useState("");
  const [ops, setOps] = useState("");
  const [medicine, setMedicine] = useState("");
  const [remark, setRemark] = useState("");

  const [hatchDate, setHatchDate] = useState("");
  const [chicksReceived, setChicksReceived] = useState("");
  const [proprietor, setProprietor] = useState("");
  const [henHoused, setHenHoused] = useState("");
  const [setupPeriod, setSetupPeriod] = useState<LayerPeriod>("growing");
  const [typeFields, setTypeFields] = useState<Record<string, string>>({});
  const [batchOpen, setBatchOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<LocalHatcheryBatch | null>(null);
  const [batchForm, setBatchForm] = useState<Record<string, string>>({});
  const [liveBatches, setLiveBatches] = useState<LocalHatcheryBatch[]>([]);
  const [batchesLoading, setBatchesLoading] = useState(false);
  const [recordBook, setRecordBook] = useState<RecordBookResponse | null>(null);
  const [mitraUnit, setMitraUnit] = useState<FarmUnit | null>(null);
  const [transportMortality, setTransportMortality] = useState("");
  const [loadedWeeks, setLoadedWeeks] = useState<Set<number>>(() => new Set());
  const [weekLoadingKey, setWeekLoadingKey] = useState<string | null>(null);

  const contentWidth = pageContentWidth(width);
  const farmType = (farm?.farmType ?? "layer") as FarmUnitType;
  const dailyProfile = resolveDailyProfile(farmType);
  const isHatchery = dailyProfile === "hatchery";
  const useLayerPhases = usesLayerPhaseSheets(dailyProfile);
  const book = shed?.flockBook ?? emptyFlockBook();
  const flockBookMinAgeDay = useMemo(() => {
    const fromBook = minRecordBookAgeDay(recordBook);
    const fromUnit = minRecordBookAgeDay(mitraUnit);
    return Math.max(fromBook, fromUnit);
  }, [recordBook, mitraUnit]);
  const flockBookMinWeek = useMemo(
    () => weekNoFromAgeDay(flockBookMinAgeDay),
    [flockBookMinAgeDay],
  );
  const records = useMemo(
    () => sortRecords(book.dailyRecords).filter((row) => row.dayNumber >= flockBookMinAgeDay),
    [book.dailyRecords, flockBookMinAgeDay],
  );

  const flockSetupDisplay = useMemo(() => {
    if (liveApi && recordBook) {
      return {
        hatchDate: recordBook.hatch_date ? isoToSlashDate(recordBook.hatch_date) : "—",
        chicksReceived: recordBook.chicks_received ?? 0,
        transportMortality: recordBook.transport_mortality ?? 0,
        henHoused: recordBook.hen_housed,
        proprietor: recordBook.proprietor?.trim() || "—",
        liveBirds: recordBook.live_birds,
      };
    }
    return {
      hatchDate: book.hatchDate ? isoToSlashDate(book.hatchDate) : book.hatchDate || "—",
      chicksReceived: book.chicksReceived,
      transportMortality: book.transportMortality ?? 0,
      henHoused: book.henHoused,
      proprietor: book.proprietor?.trim() || "—",
      liveBirds: latestFlockSize(book),
    };
  }, [liveApi, recordBook, book]);

  const resolveExportBook = useCallback(async (): Promise<ShedFlockBook> => {
    if (liveApi && mitraUnit && unitId) {
      return buildExportFlockBook(mitraUnit);
    }
    return book;
  }, [liveApi, mitraUnit, unitId, book]);

  // The form's flock size always follows the chosen date.
  useEffect(() => {
    if (!entryOpen || !/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) return;
    const day = dayNumberFromHatch(book.hatchDate || date.trim(), date.trim());
    const placement = book.henHoused || book.chicksReceived || 0;
    setFlockSize(String(openingForDay(book.dailyRecords, day, placement) || ""));
  }, [entryOpen, date, book]);

  const goFarmMitra = useCallback(() => {
    router.replace("/(tabs)/(farm)/records" as Href);
  }, [router]);

  useFocusEffect(
    useCallback(() => {
      const onBack = () => {
        goFarmMitra();
        return true;
      };
      const sub = BackHandler.addEventListener("hardwareBackPress", onBack);
      return () => sub.remove();
    }, [goFarmMitra]),
  );

  useFocusEffect(
    useCallback(() => {
      if (liveApi && unitId) {
        void queryClient.invalidateQueries({ queryKey: ["mitra", "billing-inventory", unitId] });
      }
    }, [liveApi, unitId, queryClient]),
  );

  const refresh = async () => {
    if (!userId || !params.farmId || !params.shedId) return;
    try {
      if (liveApi) {
        const found = await loadMitraFarmShed(params.shedId);
        setFarm(found?.farm ?? null);
        setShed(found?.shed ?? null);
        setMitraUnit(found?.unit ?? null);
        setRecordBook(found?.recordBook ?? null);
        if (found?.recordBook?.hatch_date) {
          const startAge = Math.max(
            minRecordBookAgeDay(found.recordBook),
            found.unit ? minRecordBookAgeDay(found.unit) : 1,
          );
          const entryWeek = weekNoFromAgeDay(startAge);
          const todayWeek = weekNoFromAgeDay(ageDayFromHatch(found.recordBook.hatch_date));
          const weeks = new Set<number>([entryWeek]);
          if (todayWeek >= entryWeek) weeks.add(todayWeek);
          setLoadedWeeks(weeks);
        } else {
          setLoadedWeeks(new Set());
        }
        void queryClient.invalidateQueries({ queryKey: ["mitra", "billing-inventory", params.shedId] });
        return;
      }
      const found = await loadFarmShed(userId, params.farmId, params.shedId);
      setFarm(found?.farm ?? null);
      setShed(found?.shed ?? null);
    } catch (err) {
      setMessage(formatApiUserMessage(err, t, { fallback: t("Could not load farm records.") }));
      setFarm(null);
      setShed(null);
    }
  };

  useEffect(() => {
    void refresh();
  }, [userId, params.farmId, params.shedId, liveApi]);

  const refreshHatcheryBatches = useCallback(async () => {
    if (!isHatchery || !unitId) return;
    if (!liveApi) {
      setLiveBatches(book.hatcheryBatches ?? []);
      return;
    }
    setBatchesLoading(true);
    try {
      const page = await listHatcheryBatches(unitId, { limit: 100 });
      setLiveBatches(page.items.map(apiHatcheryBatchToLocal));
    } catch (err) {
      setMessage(formatApiUserMessage(err, t, { fallback: t("Could not load hatchery batches.") }));
      setLiveBatches([]);
    } finally {
      setBatchesLoading(false);
    }
  }, [isHatchery, unitId, liveApi, book.hatcheryBatches, t]);

  useEffect(() => {
    void refreshHatcheryBatches();
  }, [refreshHatcheryBatches, records.length, shed?.flockBook?.hatcheryBatches?.length]);

  useEffect(() => {
    if (recordBook?.hatch_date && collapseMode === "week") {
      const startAge = recordBook.record_book_start_age_day ?? recordBookStartAgeDay(recordBook);
      const entryWeek = weekNoFromAgeDay(startAge);
      setExpanded({ [`week-${entryWeek}`]: true });
      return;
    }
    if (!records.length) return;
    const latest = records[records.length - 1];
    const week = weekFromDayNumber(latest.dayNumber);
    const key = collapseMode === "week" ? `week-${week}` : `month-${monthKeyFromDate(latest.date)}`;
    setExpanded((current) => ({ ...current, [key]: true }));
  }, [records.length, collapseMode, recordBook?.hatch_date, recordBook?.unit_id]);

  const genericRecordGroups = useMemo(() => {
    if (useLayerPhases) return null;
    const groups = new Map<string, ShedDailyRecord[]>();
    records.forEach((record) => {
      if (record.dayNumber < flockBookMinAgeDay) return;
      const key =
        collapseMode === "week"
          ? `week-${weekFromDayNumber(record.dayNumber)}`
          : `month-${monthKeyFromDate(record.date)}`;
      const list = groups.get(key) ?? [];
      list.push(record);
      groups.set(key, list);
    });
    return {
      sheet: "growing" as const,
      groups: [...groups.entries()].map(([key, items]) => ({
        key,
        label:
          collapseMode === "week"
            ? `${t("Week")} ${key.replace("week-", "")}`
            : monthLabel(key.replace("month-", "")),
        items,
      })),
    };
  }, [records, collapseMode, t, useLayerPhases, flockBookMinAgeDay]);

  const phaseGroups = useMemo(() => {
    if (!useLayerPhases) return [];
    if (recordBook?.hatch_date && recordBook.weeks.length && collapseMode === "week") {
      return LAYER_PHASES.map((phase) => {
        const groups = recordBook.weeks
          .filter((w) => w.week_no >= flockBookMinWeek)
          .filter((w) => resolvePhase(w.day_from).id === phase.id)
          .map((w) => {
            const key = `week-${w.week_no}`;
            const items = records.filter((r) => r.dayNumber >= w.day_from && r.dayNumber <= w.day_to);
            return {
              key,
              label: `${t("Week")} ${w.week_no}`,
              items,
            };
          });
        return { phase, groups };
      }).filter((section) => section.groups.length > 0);
    }
    return LAYER_PHASES.map((phase) => {
      const phaseRecords = records.filter((record) => resolvePhase(record.dayNumber).id === phase.id);
      const groups = new Map<string, ShedDailyRecord[]>();
      phaseRecords.forEach((record) => {
        const key =
          collapseMode === "week"
            ? `week-${weekFromDayNumber(record.dayNumber)}`
            : `month-${monthKeyFromDate(record.date)}`;
        const list = groups.get(key) ?? [];
        list.push(record);
        groups.set(key, list);
      });
      return {
        phase,
        groups: [...groups.entries()].map(([key, items]) => ({
          key,
          label:
            collapseMode === "week"
              ? `${t("Week")} ${key.replace("week-", "")}`
              : monthLabel(key.replace("month-", "")),
          items,
        })),
      };
    })
      .map((section) => ({
        ...section,
        groups: section.groups.filter((g) => {
          if (collapseMode !== "week") return true;
          const weekNo = Number(g.key.replace("week-", ""));
          return Number.isFinite(weekNo) ? weekNo >= flockBookMinWeek : true;
        }),
      }))
      .filter(
        (section) =>
          section.groups.length > 0 ||
          (records.length === 0 && section.phase.id === "growing" && flockBookMinWeek <= 17),
      );
  }, [records, collapseMode, t, useLayerPhases, recordBook, flockBookMinWeek]);

  const parseTypeFieldsFromStrings = useCallback(
    (source: Record<string, string>, defs: MitraTypeFieldDef[]): Record<string, number | string> => {
      const out: Record<string, number | string> = {};
      defs.forEach((def) => {
        const raw = source[def.key]?.trim();
        if (!raw) return;
        if (def.kind === "text") out[def.key] = raw;
        else {
          const n = Number(raw);
          if (Number.isFinite(n)) out[def.key] = n;
        }
      });
      return out;
    },
    [],
  );

  const loadTypeFieldsToForm = useCallback((record?: ShedDailyRecord | null) => {
    const defs = formTypeFields(dailyProfile, record?.period ?? period);
    const next: Record<string, string> = {};
    defs.forEach((def) => {
      const v = record?.typeData?.[def.key];
      if (v != null) next[def.key] = String(v);
    });
    if (record?.eggNumbers != null && next.good_eggs == null) {
      const broken = Number(next.broken_eggs ?? 0) || 0;
      next.good_eggs = String(Math.max(0, record.eggNumbers - broken));
    }
    setTypeFields(next);
  }, [dailyProfile, period]);

  const syncPeriodFromDate = (nextDate: string, nextHatch = book.hatchDate) => {
    const day = dayNumberFromHatch(nextHatch || nextDate, nextDate);
    const phase = resolvePhase(day);
    setPeriod(phase.period);
  };

  const openAddEntry = () => {
    const nextDate = addRecordTargetDate(book, flockBookMinAgeDay);
    const targetAge = dayNumberFromHatch(book.hatchDate || nextDate, nextDate);
    const gaps = missingEntryDaysBefore(book, flockBookMinAgeDay, targetAge);
    setEntryGapHint(
      gaps > 0
        ? `${n(gaps)} ${t("earlier day(s) have no entry yet. You can still add today's record.")}`
        : "",
    );
    const existing = records.find((row) => row.date === nextDate && isPersistedDailyRecord(row));
    if (existing) {
      openEditEntry(existing);
      return;
    }
    const opening = openingForDay(
      book.dailyRecords,
      targetAge,
      book.henHoused || book.chicksReceived || 0,
    );
    setEditing(null);
    setDate(nextDate);
    syncPeriodFromDate(nextDate);
    setFlockSize(String(opening || book.chicksReceived || ""));
    setMortality("0");
    setFeedKg("");
    setEggTrays("");
    setEggNumbers("");
    setOps("");
    setMedicine("");
    setRemark("");
    loadTypeFieldsToForm(null);
    setEntryOpen(true);
  };

  const openEditEntry = (record: ShedDailyRecord) => {
    if (dailyProfile === "layer_like" && record.dayNumber < flockBookMinAgeDay) return;
    setEntryGapHint("");
    setEditing(record);
    setPeriod(record.period);
    setDate(record.date);
    setFlockSize(String(record.flockSize));
    setMortality(String(record.mortality));
    setFeedKg(String(record.feedKg));
    setEggTrays(record.eggTrays != null ? String(record.eggTrays) : "");
    setEggNumbers(record.eggNumbers != null ? String(record.eggNumbers) : "");
    setOps(record.operationsVaccination ?? "");
    setMedicine(record.medication ?? "");
    setRemark(record.remark ?? "");
    loadTypeFieldsToForm(record);
    setEntryOpen(true);
  };

  const syncHenHousedFromChicksTransport = (chicksRaw: string, transportRaw: string) => {
    const chicks = Number(chicksRaw) || 0;
    const transport = Number(transportRaw) || 0;
    setHenHoused(String(Math.max(0, chicks - transport)));
  };

  const openSetup = () => {
    setHatchDate(book.hatchDate || localIsoDate());
    setChicksReceived(String(book.chicksReceived || ""));
    setTransportMortality(String(book.transportMortality ?? 0));
    setProprietor(book.proprietor || "");
    setHenHoused(String(book.henHoused || book.chicksReceived || ""));
    setSetupPeriod(book.period || "growing");
    setSetupOpen(true);
  };

  const saveSetup = async () => {
    if (!farm || !shed) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(hatchDate.trim())) {
      setMessage(t("Enter a full hatch date like 20/11/2026."));
      return;
    }
    const chicks = Number(chicksReceived) || 0;
    const transport = Number(transportMortality) || 0;
    const nextBook = emptyFlockBook({
      ...book,
      hatchDate: hatchDate.trim(),
      chicksReceived: chicks,
      transportMortality: transport,
      proprietor: proprietor.trim(),
      henHoused: Number(henHoused) || Math.max(0, chicks - transport),
      period: setupPeriod,
      dailyRecords: book.dailyRecords,
    });
    try {
      if (liveApi) {
        await saveMitraFlockSetup(unitId || farm.id, nextBook);
        await refresh();
      } else {
        const nextShed = { ...shed, flockBook: nextBook };
        const nextFarm = await updateShedInFarm(farm, nextShed);
        setFarm(nextFarm);
        setShed(nextFarm.sheds.find((item) => item.id === shed.id) ?? nextShed);
      }
      setSetupOpen(false);
      setMessage("");
    } catch (err) {
      setMessage(formatApiUserMessage(err, t, { fallback: t("Could not save flock setup.") }));
    }
  };

  const saveEntry = async () => {
    if (!farm || !shed) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date.trim()) || !flockSize.trim()) {
      setMessage(t("Enter a full date (DD/MM/YYYY) and flock size."));
      return;
    }
    const layingEntry = useLayerPhases && period === "laying";
    const goodEggs = Number(typeFields.good_eggs) || 0;
    const brokenEggs = Number(typeFields.broken_eggs) || 0;
    const typedTotal = goodEggs + brokenEggs;
    const trays = layingEntry ? typedTotal / 30 : Number(eggTrays) || 0;
    const eggs = layingEntry
      ? typedTotal
      : eggNumbers.trim()
        ? Number(eggNumbers)
        : calcEggNumbers(trays);
    const typeDefs = formTypeFields(dailyProfile, period);
    const typeData = parseTypeFieldsFromStrings(typeFields, typeDefs);
    const record = buildDailyRecord({
      id: editing?.id,
      date: date.trim(),
      hatchDate: book.hatchDate || date.trim(),
      period: useLayerPhases ? period : "growing",
      flockSize: Number(flockSize) || 0,
      mortality: Number(mortality) || 0,
      feedKg: Number(feedKg) || 0,
      eggTrays: useLayerPhases && period === "laying" ? trays : undefined,
      eggNumbers: useLayerPhases && period === "laying" ? eggs : undefined,
      operationsVaccination: ops,
      medication: medicine,
      remark,
      typeData: Object.keys(typeData).length ? typeData : undefined,
    });

    if (dailyProfile === "layer_like" && record.dayNumber < flockBookMinAgeDay) {
      setMessage(
        t("Daily records before your flock start week cannot be added. Open weeks from your entry date onward."),
      );
      return;
    }

    try {
      if (liveApi) {
        const isScaffoldEdit = editing?.id.startsWith("scaffold-");
        await saveMitraDailyEntry(unitId || farm.id, record, {
          isEdit: Boolean(editing) && !isScaffoldEdit,
          farmType,
        });
        await refresh();
      } else {
        const without = book.dailyRecords.filter((item) => item.id !== record.id);
        const phase = resolvePhase(record.dayNumber);
        const nextBook = { ...book, period: phase.period, dailyRecords: carryForwardFlock([...without, record], book.henHoused || book.chicksReceived || 0) };
        const nextShed = { ...shed, flockBook: nextBook };
        const nextFarm = await updateShedInFarm(farm, nextShed);
        setFarm(nextFarm);
        setShed(nextFarm.sheds.find((item) => item.id === shed.id) ?? nextShed);
      }
      setEntryOpen(false);
      setEditing(null);
      setMessage("");
      const groupKey =
        collapseMode === "week"
          ? `week-${weekFromDayNumber(record.dayNumber)}`
          : `month-${monthKeyFromDate(record.date)}`;
      setExpanded((current) => ({ ...current, [groupKey]: true }));
    } catch (err) {
      setMessage(formatApiUserMessage(err, t, { fallback: t("Could not save daily record.") }));
    }
  };

  const deleteEntry = async (record: ShedDailyRecord) => {
    if (!farm || !shed) return;
    if (dailyProfile === "layer_like" && record.dayNumber < flockBookMinAgeDay) return;
    try {
      if (liveApi) {
        if (record.id.startsWith("scaffold-")) return;
        await removeMitraDailyEntry(unitId || farm.id, record.id);
        await refresh();
        return;
      }
      const nextBook = { ...book, dailyRecords: carryForwardFlock(book.dailyRecords.filter((item) => item.id !== record.id), book.henHoused || book.chicksReceived || 0) };
      const nextShed = { ...shed, flockBook: nextBook };
      const nextFarm = await updateShedInFarm(farm, nextShed);
      setFarm(nextFarm);
      setShed(nextFarm.sheds.find((item) => item.id === shed.id) ?? nextShed);
    } catch (err) {
      setMessage(formatApiUserMessage(err, t, { fallback: t("Could not delete daily record.") }));
    }
  };

  const handleShareWhatsApp = async () => {
    if (!farm || !shed) return;
    setBusy(true);
    try {
      const exportBook = await resolveExportBook();
      const uri = await generateFarmRecordPdf({
        farmName: farm.name,
        shedName: shed.name,
        place: farm.place,
        book: exportBook,
      });
      const result = await shareFarmRecordOnWhatsApp(
        uri,
        `Farm Mitra record · ${farm.name} / ${shed.name}\nHatch: ${book.hatchDate} · Records: ${records.length}`,
        { farmName: farm.name, shedName: shed.name },
      );
      if (result.mode === "download") {
        setMessage(
          t(
            "PDF downloaded. In WhatsApp, tap the attach (+) icon and choose the farm-mitra-shed-record.pdf file.",
          ),
        );
      }
    } catch (error) {
      console.error("Could not share shed record PDF.", error);
      Alert.alert(t("Unable to share"), formatApiUserMessage(error, t, { fallback: t("Please try again.") }));
    } finally {
      setBusy(false);
    }
  };

  const handleOpenPdf = async () => {
    if (!farm || !shed) return;
    setBusy(true);
    try {
      const exportBook = await resolveExportBook();
      await handleOpenPdfConfirmed(exportBook);
    } catch (error) {
      console.error("Could not open shed record PDF.", error);
      setBannerVariant("error");
      Alert.alert(t("Unable to open PDF"), formatApiUserMessage(error, t, { fallback: t("Please try again.") }));
    } finally {
      setBusy(false);
    }
  };

  const handleOpenPdfConfirmed = async (exportBook: ShedFlockBook) => {
    if (!farm || !shed) return;
    try {
      const uri = await generateFarmRecordPdf({
        farmName: farm.name,
        shedName: shed.name,
        place: farm.place,
        book: exportBook,
      });
      await shareFarmRecordPdf(uri, {
        farmName: farm.name,
        shedName: shed.name,
        dialogTitle: `${shed.name} record book`,
      });
    } catch (error) {
      console.error("Could not open shed record PDF.", error);
      Alert.alert(t("Unable to open PDF"), formatApiUserMessage(error, t, { fallback: t("Please try again.") }));
    } finally {
      setBusy(false);
    }
  };

  const ensureWeekLoaded = useCallback(
    async (weekNo: number, groupKey: string) => {
      if (weekNo < flockBookMinWeek) return;
      if (!liveApi || !params.farmId || !params.shedId || !recordBook || loadedWeeks.has(weekNo)) return;
      const { day_from, day_to } = dayRangeForWeek(weekNo);
      setWeekLoadingKey(groupKey);
      try {
        const slice = await getRecordBook(params.farmId, params.shedId, {
          include_days: true,
          include_weeks: false,
          day_from,
          day_to,
        });
        const merged = mergeRecordBookMeta(recordBook, slice);
        setRecordBook(merged);
        if (shed) {
          const nextBook = flockBookFromRecordBook(merged, book);
          setShed({ ...shed, flockBook: nextBook });
        }
        setLoadedWeeks((prev) => new Set(prev).add(weekNo));
      } catch (err) {
        setMessage(formatApiUserMessage(err, t, { fallback: t("Could not load this week.") }));
      } finally {
        setWeekLoadingKey(null);
      }
    },
    [liveApi, params.farmId, params.shedId, recordBook, loadedWeeks, shed, book, t, flockBookMinWeek],
  );

  const toggleGroup = (key: string) => {
    const willOpen = !expanded[key];
    if (willOpen && collapseMode === "week" && key.startsWith("week-")) {
      const weekNo = Number(key.replace("week-", ""));
      if (Number.isFinite(weekNo)) void ensureWeekLoaded(weekNo, key);
    }
    setExpanded((current) => ({ ...current, [key]: !current[key] }));
  };

  const collapseAll = () => setExpanded({});
  const expandAll = () => {
    const next: Record<string, boolean> = {};
    const groups = useLayerPhases ? phaseGroups.flatMap((s) => s.groups) : (genericRecordGroups?.groups ?? []);
    groups.forEach((group) => {
      next[group.key] = true;
    });
    setExpanded(next);
  };

  const isSheetOpen = (sheetKey: string) => sheetOpen[sheetKey] !== false;

  const toggleSheet = (sheetKey: string) => {
    setSheetOpen((current) => ({
      ...current,
      [sheetKey]: !(current[sheetKey] !== false),
    }));
  };

  const openAddBatch = () => {
    setEditingBatch(null);
    setBatchForm({ batch_code: `B-${localIsoDate().replace(/-/g, "")}` });
    setBatchOpen(true);
  };

  const openEditBatch = (batch: LocalHatcheryBatch) => {
    setEditingBatch(batch);
    const form: Record<string, string> = { batch_code: batch.batchCode };
    if (batch.sourceFarm) form.source_farm = batch.sourceFarm;
    if (batch.setDate) form.set_date = batch.setDate;
    if (batch.eggsSet != null) form.eggs_set = String(batch.eggsSet);
    if (batch.candlingDate) form.candling_date = batch.candlingDate;
    if (batch.candlingLoss != null) form.candling_loss = String(batch.candlingLoss);
    if (batch.hatchDate) form.hatch_date = batch.hatchDate;
    if (batch.fertilityPct != null) form.fertility_pct = String(batch.fertilityPct);
    if (batch.chicksHatched != null) form.chicks_hatched = String(batch.chicksHatched);
    if (batch.gradeA != null) form.grade_a = String(batch.gradeA);
    if (batch.gradeB != null) form.grade_b = String(batch.gradeB);
    if (batch.cullChicks != null) form.cull_chicks = String(batch.cullChicks);
    if (batch.remarks) form.remarks = batch.remarks;
    setBatchForm(form);
    setBatchOpen(true);
  };

  const buildLocalBatchFromForm = (): LocalHatcheryBatch | null => {
    const code = batchForm.batch_code?.trim();
    if (!code) {
      setMessage(t("Enter a batch code."));
      return null;
    }
    const numField = (key: string) => {
      const raw = batchForm[key]?.trim();
      if (!raw) return undefined;
      const n = Number(raw);
      return Number.isFinite(n) ? n : undefined;
    };
    return {
      id: editingBatch?.id ?? `batch-${Date.now()}`,
      batchCode: code,
      sourceFarm: batchForm.source_farm?.trim() || undefined,
      setDate: batchForm.set_date?.trim() || undefined,
      eggsSet: numField("eggs_set"),
      candlingDate: batchForm.candling_date?.trim() || undefined,
      candlingLoss: numField("candling_loss"),
      hatchDate: batchForm.hatch_date?.trim() || undefined,
      fertilityPct: numField("fertility_pct"),
      chicksHatched: numField("chicks_hatched"),
      gradeA: numField("grade_a"),
      gradeB: numField("grade_b"),
      cullChicks: numField("cull_chicks"),
      remarks: batchForm.remarks?.trim() || undefined,
    };
  };

  const saveBatch = async () => {
    if (!farm || !shed) return;
    const local = buildLocalBatchFromForm();
    if (!local) return;
    try {
      if (liveApi) {
        const data = hatcheryBatchToApiData(local);
        if (editingBatch && /^[0-9a-f-]{36}$/i.test(editingBatch.id)) {
          await updateHatcheryBatch(unitId || farm.id, editingBatch.id, {
            batch_code: local.batchCode,
            data,
          });
        } else {
          await createHatcheryBatch(unitId || farm.id, { batch_code: local.batchCode, data });
        }
        await refreshHatcheryBatches();
      } else {
        const prev = book.hatcheryBatches ?? [];
        const without = prev.filter((item) => item.id !== local.id);
        const nextBook = { ...book, hatcheryBatches: [...without, local] };
        const nextShed = { ...shed, flockBook: nextBook };
        const nextFarm = await updateShedInFarm(farm, nextShed);
        setFarm(nextFarm);
        setShed(nextFarm.sheds.find((item) => item.id === shed.id) ?? nextShed);
        setLiveBatches(nextBook.hatcheryBatches ?? []);
      }
      setBatchOpen(false);
      setEditingBatch(null);
      setMessage("");
    } catch (err) {
      setMessage(formatApiUserMessage(err, t, { fallback: t("Could not save hatchery batch.") }));
    }
  };

  const deleteBatch = async (batch: LocalHatcheryBatch) => {
    if (!farm || !shed) return;
    try {
      if (liveApi && /^[0-9a-f-]{36}$/i.test(batch.id)) {
        await deleteHatcheryBatch(unitId || farm.id, batch.id);
        await refreshHatcheryBatches();
        return;
      }
      const nextBook = {
        ...book,
        hatcheryBatches: (book.hatcheryBatches ?? []).filter((item) => item.id !== batch.id),
      };
      const nextShed = { ...shed, flockBook: nextBook };
      const nextFarm = await updateShedInFarm(farm, nextShed);
      setFarm(nextFarm);
      setShed(nextFarm.sheds.find((item) => item.id === shed.id) ?? nextShed);
      setLiveBatches(nextBook.hatcheryBatches ?? []);
    } catch (err) {
      setMessage(formatApiUserMessage(err, t, { fallback: t("Could not delete hatchery batch.") }));
    }
  };

  const previewDay = dayNumberFromHatch(book.hatchDate || date, date);
  const previewPhase = resolvePhase(previewDay);
  const previewFeedPerBird = calcFeedPerBirdG(Number(feedKg) || 0, Number(flockSize) || 0);
  const showLayingColumns = useLayerPhases && period === "laying";
  const previewGood = Number(typeFields.good_eggs) || 0;
  const previewBroken = Number(typeFields.broken_eggs) || 0;
  const previewEggs = showLayingColumns
    ? previewGood + previewBroken
    : eggNumbers.trim()
      ? Number(eggNumbers)
      : calcEggNumbers(Number(eggTrays) || 0);
  const previewLay = calcLayPercent(previewEggs, Number(flockSize) || 0);
  const previewTrays = previewEggs / 30;
  const showBroilerOps = dailyProfile === "broiler_like" || dailyProfile === "pullet";
  const entryTypeFields = formTypeFields(dailyProfile, period);
  const recordBookTypeLabel = farmTypeRecordLabel(farmType);

  const renderRow = (record: ShedDailyRecord, cols: SheetColumn[], rowIndex: number) => {
    const bg = rowIndex % 2 === 0 ? SHEET_COLORS.rowA : SHEET_COLORS.rowB;
    return (
      <Pressable
        key={record.id}
        onPress={() => openEditEntry(record)}
        onLongPress={() => void deleteEntry(record)}
        style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: SHEET_COLORS.grid }}
      >
        {cols.map((col) => (
          <GridCell key={col.key} align={col.align} background={bg} width={col.width}>
            {profileDisplayCell(record, col.key, book.henHoused)}
          </GridCell>
        ))}
      </Pressable>
    );
  };

  const renderGroupSummaryRow = (
    group: { key: string; label: string; items: ShedDailyRecord[] },
    cols: SheetColumn[],
  ) => {
    if (!group.items.length) return null;
    const summaryLabel =
      collapseMode === "week"
        ? `${t("Week")} ${group.key.replace("week-", "")} ${t("total")}`
        : `${group.label} ${t("total")}`;
    const cells = summarizeGroupCells(group.items, cols, {
      label: summaryLabel,
      mode: collapseMode,
      henHoused: book.henHoused,
    });
    return (
      <View
        key={`${group.key}-summary`}
        accessibilityLabel={summaryLabel}
        style={{
          flexDirection: "row",
          borderBottomWidth: 1.5,
          borderBottomColor: SHEET_COLORS.grid,
          backgroundColor: "#DCFCE7",
        }}
      >
        {cols.map((col) => (
          <GridCell
            key={col.key}
            align={col.key === "date" || col.key === "remark" ? "left" : col.align}
            background="#BBF7D0"
            color="#14532D"
            header
            width={col.width}
          >
            {cells[col.key] ?? "—"}
          </GridCell>
        ))}
      </View>
    );
  };

  const renderPhaseSheet = (
    phaseId: LayerPhaseId,
    sheet: "growing" | "laying",
    farmTitle: string,
    phaseTitle: string,
    meta: { label: string; value: string }[],
    groups: { key: string; label: string; items: ShedDailyRecord[] }[],
    colsOverride?: SheetColumn[],
  ) => {
    const cols = colsOverride ?? columnsForSheet(sheet);
    const tableWidth = Math.max(
      cols.reduce((sum, col) => sum + col.width, 0),
      contentWidth,
    );
    const sheetKey = phaseId;
    const open = isSheetOpen(sheetKey);
    const weekHint =
      groups.length > 0
        ? groups.length === 1
          ? groups[0].label
          : `${groups[0].label} – ${groups[groups.length - 1].label}`
        : null;
    let rowIndex = 0;
    return (
      <View style={{ borderWidth: 1.5, borderColor: SHEET_COLORS.grid, borderRadius: 4, overflow: "hidden", backgroundColor: "#FFFFFF" }}>
        <View
          style={{
            flexDirection: "row",
            borderBottomWidth: open ? 1.5 : 0,
            borderBottomColor: SHEET_COLORS.grid,
            minHeight: 40,
          }}
        >
          <View
            style={{
              flex: 1.1,
              backgroundColor: SHEET_COLORS.farmBlue,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRightWidth: 1.5,
              borderRightColor: SHEET_COLORS.grid,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={{
                  color: SHEET_COLORS.farmBlueText,
                  fontFamily: "Poppins_700Bold",
                  fontSize: 11,
                  textTransform: "uppercase",
                }}
                numberOfLines={2}
              >
                {farmTitle}
              </Text>
              {!open && weekHint ? (
                <Text
                  numberOfLines={1}
                  style={{ marginTop: 2, color: SHEET_COLORS.farmBlueText, fontFamily: "Poppins_500Medium", fontSize: 10, opacity: 0.9 }}
                >
                  {weekHint}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityLabel={open ? t("Collapse section") : t("Expand section")}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              hitSlop={6}
              onPress={() => toggleSheet(sheetKey)}
              style={{
                flexShrink: 0,
                minHeight: 28,
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                borderRadius: 8,
                backgroundColor: "rgba(255,255,255,0.22)",
                paddingHorizontal: 8,
                paddingVertical: 4,
              }}
            >
              <Ionicons color={SHEET_COLORS.farmBlueText} name={open ? "chevron-up" : "chevron-down"} size={16} />
              <Text style={{ color: SHEET_COLORS.farmBlueText, fontFamily: "Poppins_700Bold", fontSize: 10 }}>
                {open ? t("Close") : t("Open")}
              </Text>
            </Pressable>
          </View>
          <View style={{ flex: 1, backgroundColor: SHEET_COLORS.phaseYellow, justifyContent: "center", alignItems: "center", paddingHorizontal: 8, paddingVertical: 8 }}>
            <Text style={{ color: SHEET_COLORS.phaseYellowText, fontFamily: "Poppins_700Bold", fontSize: 11, textAlign: "center" }} numberOfLines={2}>
              {phaseTitle}
            </Text>
          </View>
        </View>

        {open ? (
          <>
        {/* Middle title row (Hatch Date / Hen-Housed / Proprietor) — between farm banner and Date|Days */}
        <View style={{ flexDirection: "row", borderBottomWidth: 1.5, borderBottomColor: SHEET_COLORS.grid, minHeight: 36 }}>
          {meta.map((item, index) => (
            <View
              key={item.label}
              style={{
                flex: 1,
                backgroundColor: SHEET_COLORS.metaBlue,
                borderRightWidth: index < meta.length - 1 ? 1 : 0,
                borderRightColor: SHEET_COLORS.grid,
                justifyContent: "center",
                paddingHorizontal: 8,
                paddingVertical: 8,
              }}
            >
              <Text style={{ color: SHEET_COLORS.metaText, fontFamily: "Poppins_700Bold", fontSize: 10 }} numberOfLines={2}>
                {formatMetaCell(item)}
              </Text>
            </View>
          ))}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View style={{ minWidth: tableWidth }}>
            {groups.map((group) => {
              const open = Boolean(expanded[group.key]);
              return (
                <View key={`${phaseId}-${group.key}`}>
                  <Pressable
                    onPress={() => toggleGroup(group.key)}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      backgroundColor: "#FEF9C3",
                      borderBottomWidth: 1,
                      borderBottomColor: SHEET_COLORS.grid,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      width: tableWidth,
                    }}
                  >
                    <Ionicons color={SHEET_COLORS.ink} name={open ? "chevron-down" : "chevron-forward"} size={16} />
                    <Text style={{ marginLeft: 8, color: SHEET_COLORS.ink, fontFamily: "Poppins_700Bold", fontSize: 11 }}>
                      {group.label}
                      {collapseMode === "week" && recordBook?.weeks.length
                        ? (() => {
                            const w = Number(group.key.replace("week-", ""));
                            const span = dayRangeForWeek(w);
                            return ` · ${span.day_to - span.day_from + 1} ${t("days")}`;
                          })()
                        : ` · ${n(group.items.length)} ${t("days")}`}
                      {weekLoadingKey === group.key ? ` · ${t("Loading…")}` : ""}
                    </Text>
                  </Pressable>
                  {/* Column headings repeat in every open block so they stay in view while scrolling. */}
                  {open && group.items.length ? (
                    <View style={{ flexDirection: "row", borderBottomWidth: 1.5, borderBottomColor: SHEET_COLORS.grid }}>
                      {cols.map((col) => (
                        <GridCell
                          key={col.key}
                          align="center"
                          background={SHEET_COLORS.headerBg}
                          color={SHEET_COLORS.headerText}
                          header
                          width={col.width}
                        >
                          {col.label}
                        </GridCell>
                      ))}
                    </View>
                  ) : null}
                  {open
                    ? group.items.map((record) => {
                        const node = renderRow(record, cols, rowIndex);
                        rowIndex += 1;
                        return node;
                      })
                    : null}
                  {/* Week / month consumed totals — always after the block (client sketch). */}
                  {renderGroupSummaryRow(group, cols)}
                  {collapseMode === "week" && recordBook
                    ? (() => {
                        const weekNo = Number(group.key.replace("week-", ""));
                        const week = recordBook.weeks.find((item) => item.week_no === weekNo);
                        if (!week) return null;
                        const footer = week.footer;
                        const showLayStd = weekNo >= 18;
                        const totalCulls = footer.total_culls ?? 0;
                        const cumCulls = footer.cumulative_culls ?? 0;
                        const tailMetrics =
                          weekNo === 1
                            ? [
                                `ECM ${n(footer.ecm)}`,
                                `${t("Cum culls")} ${n(cumCulls)}`,
                              ]
                            : [
                                `${t("Cum mort")} ${n(footer.cumulative_mortality ?? 0)}`,
                                `${t("Cum culls")} ${n(cumCulls)}`,
                              ];
                        const line = [
                          `${t("Week")} ${weekNo}`,
                          `${t("Flock")} ${n(footer.ending_flock)}`,
                          `${t("Mortality")} ${n(footer.total_mortality)}`,
                          `${t("Culls")} ${n(totalCulls)}`,
                          `${t("Feed")} ${formatNumber(footer.total_feed_kg, 2)}`,
                          `${t("Feed/bird")} ${formatNumber(footer.avg_feed_per_bird_g, 2)} g`,
                          `${t("Std feed")} ${formatNumber(footer.std_feed_g, 1)} g`,
                          ...tailMetrics,
                        ].join(" · ");
                        const actualText =
                          footer.actual_prod_percent != null
                            ? `[${formatNumber(footer.actual_prod_percent, 2)}%]`
                            : "—";
                        return (
                          <View
                            key={`${group.key}-pdf-footer`}
                            style={{
                              width: tableWidth,
                              backgroundColor: "#E0E7FF",
                              borderBottomWidth: 1.5,
                              borderBottomColor: SHEET_COLORS.grid,
                            }}
                          >
                            <View style={{ flexDirection: "row", alignItems: "stretch" }}>
                              <View
                                style={{
                                  flex: 1,
                                  minHeight: 36,
                                  justifyContent: "center",
                                  paddingHorizontal: 10,
                                  paddingVertical: 8,
                                }}
                              >
                                <Text numberOfLines={1} style={{ color: "#1E1B4B", fontFamily: "Poppins_700Bold", fontSize: 12 }}>
                                  {line}
                                </Text>
                              </View>
                              {showLayStd ? (
                                <>
                                  <View style={{ width: 1.5, backgroundColor: SHEET_COLORS.grid }} />
                                  <View
                                    style={{
                                      minWidth: 148,
                                      minHeight: 36,
                                      justifyContent: "center",
                                      paddingHorizontal: 10,
                                    }}
                                  >
                                    <Text numberOfLines={1} style={{ color: "#1E1B4B", fontFamily: "Poppins_700Bold", fontSize: 12 }}>
                                      {`${t("Std prod")} ${formatNumber(footer.std_prod_percent, 2)}%`}
                                    </Text>
                                  </View>
                                </>
                              ) : null}
                            </View>
                            {showLayStd ? (
                              <>
                                {/* Full-width horizontal rule — mid weight between grid and soft slate. */}
                                <View style={{ width: "100%", height: 1.5, backgroundColor: "#64748B" }} />
                                <View style={{ flexDirection: "row", alignItems: "stretch" }}>
                                  <View style={{ flex: 1, minHeight: 36, backgroundColor: "#E0E7FF" }} />
                                  <View style={{ width: 1.5, backgroundColor: SHEET_COLORS.grid }} />
                                  <View
                                    style={{
                                      minWidth: 148,
                                      minHeight: 36,
                                      justifyContent: "center",
                                      paddingHorizontal: 10,
                                      backgroundColor: "#EEF2FF",
                                    }}
                                  >
                                    <Text numberOfLines={1} style={{ color: "#312E81", fontFamily: "Poppins_700Bold", fontSize: 12 }}>
                                      {`${t("Actual")} ${actualText}`}
                                    </Text>
                                  </View>
                                </View>
                              </>
                            ) : null}
                          </View>
                        );
                      })()
                    : null}
                </View>
              );
            })}

            {!groups.length ? (
              <View style={{ padding: 14, width: tableWidth }}>
                <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>{t("No rows in this phase yet.")}</Text>
              </View>
            ) : null}
          </View>
        </ScrollView>
          </>
        ) : null}
      </View>
    );
  };

  if (!farm || !shed) {
    return (
      <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: pageBg }}>
        <View style={{ padding: 18 }}>
          <Pressable onPress={goFarmMitra} style={{ minHeight: 40, flexDirection: "row", alignItems: "center" }}>
            <Ionicons color={colors.accent} name="arrow-back" size={18} />
            <Text style={{ marginLeft: 8, color: colors.accent, fontFamily: "Poppins_600SemiBold" }}>{t("Farm Mitra")}</Text>
          </Pressable>
          <Text style={{ marginTop: 20, color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 16 }}>{t("Shed record not found.")}</Text>
          <Text style={{ marginTop: 8, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 13 }}>
            {t("This shed may have been removed. Go back to Farm Mitra and open the shed again.")}
          </Text>
          <Pressable
            onPress={goFarmMitra}
            style={{ marginTop: 16, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: colors.accent, paddingHorizontal: 16 }}
          >
            <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 13 }}>{t("Back to Farm Mitra")}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: pageBg }}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 36 + contentInset }} scrollIndicatorInsets={{ bottom: contentInset }}>
        <View style={{ width: "100%", maxWidth: contentWidth, alignSelf: "center" }}>
          {/* Phones get a back button in the screen header instead. */}
          {sidebarVisible ? (
            <Pressable onPress={goFarmMitra} style={{ minHeight: 36, marginBottom: 8, flexDirection: "row", alignItems: "center", alignSelf: "flex-start" }}>
              <Ionicons color={colors.accent} name="arrow-back" size={18} />
              <Text style={{ marginLeft: 8, color: colors.accent, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>{t("Farm Mitra")}</Text>
            </Pressable>
          ) : null}

          <ModuleHeader
            title={recordBook?.farm_name ?? farm.name}
            subtitle={`${recordBook?.shed_name ?? shed.name}${farm.place ? ` · ${farm.place}` : ""} · ${recordBookTypeLabel} ${t("record book")}${recordBook?.hatch_date ? ` · ${recordBook.cycle_days} ${t("days")} / ${recordBook.cycle_weeks} ${t("weeks")}` : ""}`}
            tone="green"
            trailing={
              <Pressable
                accessibilityLabel={t("Share on WhatsApp")}
                disabled={busy}
                onPress={() => void handleShareWhatsApp()}
                style={{ minHeight: 40, flexDirection: "row", alignItems: "center", borderRadius: 10, backgroundColor: "#16A34A", paddingHorizontal: 12 }}
              >
                <Ionicons color="#FFFFFF" name="logo-whatsapp" size={18} />
                <Text style={{ marginLeft: 6, color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 11 }}>{t("WhatsApp")}</Text>
              </Pressable>
            }
          />

          {message && !setupOpen && !entryOpen && !batchOpen ? (
            <StatusBanner
              message={message}
              onDismiss={() => setMessage("")}
              style={{ marginBottom: 12 }}
              variant={bannerVariant}
            />
          ) : null}

          <View style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.card, padding: 14, marginBottom: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 10 }}>
              <Text style={{ flex: 1, color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 14, textTransform: "uppercase" }}>
                {t("Flock setup")}
              </Text>
              <Pressable onPress={openSetup} style={{ minHeight: 34, justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: colors.accent, paddingHorizontal: 10 }}>
                <Text style={{ color: colors.accent, fontFamily: "Poppins_700Bold", fontSize: 11, textTransform: "uppercase" }}>{t("Edit")}</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {[
                ["Hatch date", flockSetupDisplay.hatchDate],
                ["Chicks received", n(flockSetupDisplay.chicksReceived)],
                ["Transport mortality", n(flockSetupDisplay.transportMortality)],
                ["Hen housed", n(flockSetupDisplay.henHoused)],
                ["Proprietor", flockSetupDisplay.proprietor],
                ["Live birds", n(flockSetupDisplay.liveBirds)],
              ].map(([label, value]) => (
                <View key={label} style={{ minWidth: "45%", flexGrow: 1 }}>
                  <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 10, textTransform: "uppercase" }}>{t(label)}</Text>
                  <Text style={{ marginTop: 2, color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 13 }}>{value}</Text>
                </View>
              ))}
            </View>
          </View>

          {liveApi && !isHatchery ? (
            <View style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.promoBg, padding: 14, marginBottom: 14 }}>
              <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 14, textTransform: "uppercase", marginBottom: 10 }}>
                {t("Available stock")}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                <View style={{ minWidth: "45%", flexGrow: 1 }}>
                  <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 10, textTransform: "uppercase" }}>{t("Avail eggs")}</Text>
                  <Text style={{ marginTop: 2, color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 13 }}>
                    {billingInventory.isLoading ? "…" : n(billingInventory.data?.eggs_available ?? 0)}
                  </Text>
                </View>
                <View style={{ minWidth: "45%", flexGrow: 1 }}>
                  <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 10, textTransform: "uppercase" }}>{t("Culls stock")}</Text>
                  <Text style={{ marginTop: 2, color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 13 }}>
                    {billingInventory.isLoading ? "…" : n(billingInventory.data?.culls_stock ?? 0)}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}

          {!isHatchery ? (
          <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <Text style={{ flex: 1, minWidth: 120, color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 16 }}>{t("Daily records")}</Text>
            <View style={{ flexDirection: "row", borderWidth: 1, borderColor: colors.line, borderRadius: 10, overflow: "hidden" }}>
              {(["week", "month"] as const).map((mode) => (
                <Pressable
                  key={mode}
                  onPress={() => setCollapseMode(mode)}
                  style={{
                    minHeight: 36,
                    paddingHorizontal: 12,
                    justifyContent: "center",
                    backgroundColor: collapseMode === mode ? colors.promoBg : colors.card,
                  }}
                >
                  <Text style={{ color: collapseMode === mode ? colors.accent : colors.ink, fontFamily: "Poppins_700Bold", fontSize: 11 }}>
                    {t(mode === "week" ? "By week" : "By month")}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={collapseAll} style={{ minHeight: 36, justifyContent: "center", borderRadius: 10, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 10 }}>
              <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 11 }}>{t("Close all")}</Text>
            </Pressable>
            <Pressable onPress={expandAll} style={{ minHeight: 36, justifyContent: "center", borderRadius: 10, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 10 }}>
              <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 11 }}>{t("Open all")}</Text>
            </Pressable>
            <Pressable
              disabled={busy}
              onPress={() => void handleOpenPdf()}
              style={{ minHeight: 36, justifyContent: "center", borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, paddingHorizontal: 10 }}
            >
              <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 11 }}>{t("Open PDF")}</Text>
            </Pressable>
            <Pressable onPress={openAddEntry} style={{ minHeight: 36, flexDirection: "row", alignItems: "center", borderRadius: 10, backgroundColor: colors.accent, paddingHorizontal: 12 }}>
              <Ionicons color="#FFFFFF" name="add" size={16} />
              <Text style={{ marginLeft: 4, color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 11 }}>{t("Add record")}</Text>
            </Pressable>
          </View>

          {!records.length ? (
            <View
              style={{
                marginBottom: 14,
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 14,
                backgroundColor: colors.card,
                padding: 16,
              }}
            >
              <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 14 }}>{t("No daily records yet")}</Text>
              <Text style={{ marginTop: 6, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                {book.hatchDate
                  ? t("Flock setup is ready. Add the first daily row — it starts from the hatch date (Day 1 / Growing).")
                  : t("Set hatch date and chicks in Flock setup, then add your first daily row.")}
              </Text>
              <View style={{ marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Pressable onPress={openSetup} style={{ minHeight: 40, justifyContent: "center", borderRadius: 10, borderWidth: 1, borderColor: colors.accent, paddingHorizontal: 12 }}>
                  <Text style={{ color: colors.accent, fontFamily: "Poppins_700Bold", fontSize: 12 }}>{t("Flock setup")}</Text>
                </Pressable>
                <Pressable onPress={openAddEntry} style={{ minHeight: 40, flexDirection: "row", alignItems: "center", borderRadius: 10, backgroundColor: colors.accent, paddingHorizontal: 12 }}>
                  <Ionicons color="#FFFFFF" name="add" size={16} />
                  <Text style={{ marginLeft: 4, color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 12 }}>{t("Add record")}</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <View style={{ gap: 18 }}>
            {useLayerPhases
              ? phaseGroups.map(({ phase, groups }) => {
                  const phaseRecords = groups.flatMap((group) => group.items);
                  return (
                    <View key={phase.id}>
                      {renderPhaseSheet(
                        phase.id,
                        phase.sheet,
                        farm.name,
                        phaseBannerTitle(phase),
                        phaseMetaItems(phase, book, phaseRecords),
                        groups,
                        sheetColumnsForProfile(dailyProfile, phase.sheet),
                      )}
                    </View>
                  );
                })
              : genericRecordGroups
                ? renderPhaseSheet(
                    "growing",
                    genericRecordGroups.sheet,
                    farm.name,
                    t("Daily records"),
                    [
                      { label: "Hatch Date", value: formatHatchDisplay(book.hatchDate) },
                      { label: "Birds placed", value: String(book.chicksReceived || 0) },
                      { label: "Proprietor", value: book.proprietor || "—" },
                    ],
                    genericRecordGroups.groups,
                    sheetColumnsForProfile(dailyProfile, "growing"),
                  )
                : null}
          </View>
          </>
          ) : (
            <>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 12 }}>
                <Text style={{ flex: 1, minWidth: 120, color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 16 }}>
                  {t("Hatchery batches")}
                </Text>
                <Pressable
                  onPress={openAddBatch}
                  style={{ minHeight: 36, flexDirection: "row", alignItems: "center", borderRadius: 10, backgroundColor: colors.accent, paddingHorizontal: 12 }}
                >
                  <Ionicons color="#FFFFFF" name="add" size={16} />
                  <Text style={{ marginLeft: 4, color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 11 }}>{t("Add batch")}</Text>
                </Pressable>
              </View>

              {batchesLoading ? (
                <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12, marginBottom: 14 }}>{t("Loading…")}</Text>
              ) : null}

              {!liveBatches.length && !batchesLoading ? (
                <View
                  style={{
                    marginBottom: 14,
                    borderWidth: 1,
                    borderColor: colors.line,
                    borderRadius: 14,
                    backgroundColor: colors.card,
                    padding: 16,
                  }}
                >
                  <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 14 }}>{t("No hatchery batches yet")}</Text>
                  <Text style={{ marginTop: 6, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                    {t("Track eggs set, candling, hatch, and chick grades per batch.")}
                  </Text>
                </View>
              ) : null}

              <View style={{ gap: 10, marginBottom: 14 }}>
                {liveBatches.map((batch) => (
                  <Pressable
                    key={batch.id}
                    onPress={() => openEditBatch(batch)}
                    onLongPress={() => void deleteBatch(batch)}
                    style={{
                      borderWidth: 1,
                      borderColor: colors.line,
                      borderRadius: 14,
                      backgroundColor: colors.card,
                      padding: 14,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
                      <Text style={{ flex: 1, color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 14 }}>{batch.batchCode}</Text>
                      <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11 }}>{batch.setDate || "—"}</Text>
                    </View>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                      {[
                        ["Eggs set", batch.eggsSet != null ? n(batch.eggsSet) : "—"],
                        ["Hatch date", batch.hatchDate || "—"],
                        ["Chicks hatched", batch.chicksHatched != null ? n(batch.chicksHatched) : "—"],
                        ["Grade A", batch.gradeA != null ? n(batch.gradeA) : "—"],
                      ].map(([label, value]) => (
                        <View key={label} style={{ minWidth: "42%", flexGrow: 1 }}>
                          <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 10, textTransform: "uppercase" }}>{t(label)}</Text>
                          <Text style={{ marginTop: 2, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>{value}</Text>
                        </View>
                      ))}
                    </View>
                  </Pressable>
                ))}
              </View>
            </>
          )}
        </View>
      </ScrollView>

      <FormModal
        footer={
          <View style={{ gap: 8 }}>
            {message ? (
              <StatusBanner message={message} onDismiss={() => setMessage("")} variant="error" />
            ) : null}
            <Pressable
              onPress={() => {
                setMessage("");
                void saveSetup();
              }}
              style={{ minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: colors.accent }}
            >
              <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 14 }}>{t("Save setup")}</Text>
            </Pressable>
          </View>
        }
        onClose={() => setSetupOpen(false)}
        title="Flock setup"
        visible={setupOpen}
      >
        <DateField
          hint={t("Type day / month / year — slashes are added for you")}
          label={t("Hatch date (DD/MM/YYYY)")}
          onChangeIso={setHatchDate}
          placeholder="20/11/2026"
          value={hatchDate}
        />
        <Field
          keyboardType="numeric"
          label={t("Chicks received")}
          onChangeText={(value) => {
            setChicksReceived(value);
            syncHenHousedFromChicksTransport(value, transportMortality);
          }}
          value={chicksReceived}
        />
        <Field
          keyboardType="numeric"
          label={t("Transport mortality")}
          onChangeText={(value) => {
            setTransportMortality(value);
            syncHenHousedFromChicksTransport(chicksReceived, value);
          }}
          value={transportMortality}
        />
        <Field keyboardType="numeric" label={t("Hen housed")} onChangeText={setHenHoused} value={henHoused} />
        <Field label={t("Proprietor")} onChangeText={setProprietor} value={proprietor} />
        <Text style={{ marginBottom: 8, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11, textTransform: "uppercase" }}>{t("Default period")}</Text>
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
          {(["growing", "laying"] as const).map((item) => (
            <Pressable
              key={item}
              onPress={() => setSetupPeriod(item)}
              style={{
                flex: 1,
                minHeight: 40,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 10,
                borderWidth: 1,
                borderColor: setupPeriod === item ? colors.accent : colors.line,
                backgroundColor: setupPeriod === item ? colors.promoBg : colors.cardSoft,
              }}
            >
              <Text style={{ color: setupPeriod === item ? colors.accent : colors.ink, fontFamily: "Poppins_700Bold", fontSize: 12 }}>
                {t(item === "growing" ? "Growing" : "Laying")}
              </Text>
            </Pressable>
          ))}
        </View>
      </FormModal>

      <FormModal
        footer={
          <View style={{ gap: 8 }}>
            {message ? (
              <StatusBanner message={message} onDismiss={() => setMessage("")} variant="error" />
            ) : null}
            <Pressable onPress={() => void saveEntry()} style={{ minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: colors.accent }}>
              <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 14 }}>{t("Save record")}</Text>
            </Pressable>
          </View>
        }
        onClose={() => {
          setEntryOpen(false);
          setEntryGapHint("");
        }}
        size="large"
        title={editing ? "Edit daily record" : "Add daily record"}
        visible={entryOpen}
      >
        {entryGapHint ? (
          <StatusBanner message={entryGapHint} onDismiss={() => setEntryGapHint("")} style={{ marginBottom: 10 }} variant="info" />
        ) : null}
        <View style={{ borderRadius: 4, overflow: "hidden", borderWidth: 1.5, borderColor: SHEET_COLORS.grid, marginBottom: 12 }}>
          <View style={{ backgroundColor: SHEET_COLORS.phaseYellow, paddingHorizontal: 10, paddingVertical: 8 }}>
            <Text style={{ color: SHEET_COLORS.phaseYellowText, fontFamily: "Poppins_700Bold", fontSize: 12 }}>{phaseBannerTitle(previewPhase)}</Text>
          </View>
          <View style={{ backgroundColor: SHEET_COLORS.metaBlue, paddingHorizontal: 10, paddingVertical: 8 }}>
            <Text style={{ color: SHEET_COLORS.metaText, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
              {t("Day")} {n(previewDay)} · {t("Week")} {n(weekFromDayNumber(previewDay))} · {weekRangeLabel(previewPhase)}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <View style={{ flex: 1, minWidth: 160, marginBottom: 10 }}>
            <Text style={{ marginBottom: 6, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11, textTransform: "uppercase" }}>
              {t("Date (DD/MM/YYYY)")}
            </Text>
            <View style={{ minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: colors.cardSoft, justifyContent: "center", paddingHorizontal: 12 }}>
              <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>{isoToSlashDate(date) || "—"}</Text>
            </View>
            <Text style={{ marginTop: 4, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
              {editing ? t("Fixed for this row") : t("Today's flock age (calendar date)")}
            </Text>
          </View>
          <View style={{ flex: 1, minWidth: 160, marginBottom: 10 }}>
            <Text style={{ marginBottom: 6, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11, textTransform: "uppercase" }}>
              {t("Flock size")}
            </Text>
            <View style={{ minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: colors.cardSoft, justifyContent: "center", paddingHorizontal: 12 }}>
              <Text style={{ color: colors.ink, fontFamily: "Poppins_700Bold", fontSize: 14 }}>{n(Math.max(0, Number(flockSize) || 0))}</Text>
            </View>
            <Text style={{ marginTop: 4, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 10 }}>
              {t("Opening birds. Mortality sets the next day.")}
            </Text>
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Field keyboardType="numeric" label={t("Mortality")} onChangeText={setMortality} value={mortality} />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Field keyboardType="decimal-pad" label={t("Feed (Kg)")} onChangeText={setFeedKg} value={feedKg} />
          </View>
          {entryTypeFields.map((field) => (
            <View key={field.key} style={{ flex: 1, minWidth: 160 }}>
              <Field
                keyboardType={field.kind === "decimal" ? "decimal-pad" : field.kind === "int" ? "numeric" : "default"}
                label={t(field.label)}
                onChangeText={(value) => setTypeFields((current) => ({ ...current, [field.key]: value }))}
                value={typeFields[field.key] ?? ""}
              />
            </View>
          ))}
          {!showLayingColumns && (useLayerPhases || showBroilerOps) ? (
            <>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Field label={t("Operations/Vaccination")} onChangeText={setOps} value={ops} />
              </View>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Field label={t("Medication")} onChangeText={setMedicine} value={medicine} />
              </View>
            </>
          ) : null}
        </View>

        <Field label={t("Remark")} onChangeText={setRemark} value={remark} />

        <View style={{ borderRadius: 12, backgroundColor: colors.cardSoft, padding: 12, marginBottom: 12 }}>
          <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11, textTransform: "uppercase" }}>{t("Auto calculated")}</Text>
          <Text style={{ marginTop: 6, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
            {t("Birds left")} {n(Math.max(0, (Number(flockSize) || 0) - (Number(mortality) || 0) - (Number(typeFields.culls_removed) || 0)))}
            {" · "}
            {t("Feed/bird (gm)")} {formatNumber(previewFeedPerBird)}
            {showLayingColumns ? ` · ${t("Eggs numbers")} ${n(previewEggs)} · ${t("Percentage %")} ${formatNumber(previewLay)}` : ""}
          </Text>
        </View>

      </FormModal>

      <FormModal
        footer={
          <View style={{ gap: 8 }}>
            {message ? (
              <StatusBanner message={message} onDismiss={() => setMessage("")} variant="error" />
            ) : null}
            <Pressable onPress={() => void saveBatch()} style={{ minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: colors.accent }}>
              <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 14 }}>{t("Save batch")}</Text>
            </Pressable>
          </View>
        }
        onClose={() => {
          setBatchOpen(false);
          setEditingBatch(null);
        }}
        size="large"
        title={editingBatch ? t("Edit hatchery batch") : t("Add hatchery batch")}
        visible={batchOpen}
      >
        {HATCHERY_BATCH_FIELDS.map((field) =>
          field.kind === "date" ? (
            <DateField
              key={field.key}
              label={t(field.label)}
              onChangeIso={(iso) => setBatchForm((current) => ({ ...current, [field.key]: iso }))}
              placeholder="20/11/2026"
              value={batchForm[field.key] ?? ""}
            />
          ) : (
            <Field
              key={field.key}
              keyboardType={field.kind === "decimal" ? "decimal-pad" : field.kind === "int" ? "numeric" : "default"}
              label={t(field.label)}
              onChangeText={(value) => setBatchForm((current) => ({ ...current, [field.key]: value }))}
              value={batchForm[field.key] ?? ""}
            />
          ),
        )}
      </FormModal>
    </SafeAreaView>
  );
}
