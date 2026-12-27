import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FarmUnitTypeSelect } from "../../../components/farm/FarmUnitTypeSelect";
import { LayerFlockSetupFields, resetLayerFlockForm } from "../../../components/farm/LayerFlockSetupFields";
import { LocationCascade } from "../../../components/profile/LocationCascade";
import { EmptyState } from "../../../components/ui/EmptyState";
import { FormModal } from "../../../components/ui/FormModal";
import { ModuleHeader } from "../../../components/ui/ModuleHeader";
import { pageToneColor } from "../../../components/ui/SectionTitle";
import { PictureSymbol } from "../../../components/ui/PictureSymbol";
import { StatusBanner } from "../../../components/ui/StatusBanner";
import { useAppLayout } from "../../../hooks/useAppLayout";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { useLiveMarketApiEnabled } from "../../../hooks/useMarketDemoMode";
import {
  useMitraFarmTypes,
  useDeleteMitraUnit,
  useMitraBilling,
  useMitraTrashedFarms,
  useMitraTrashedUnits,
  usePurgeMitraFarm,
  usePurgeMitraUnit,
  useRestoreMitraFarm,
  useRestoreMitraUnit,
} from "../../../hooks/useMitra";
import {
  addMitraShedToFarm,
  createMitraFarmUnit,
  deleteMitraFarmById,
  exportMitraUnitFlockRecord,
  loadMitraFarms,
} from "../../../services/mitraFarmAdapter";
import { FARM_TYPE_LABELS, type FarmUnitType, type TrashedFarmUnit } from "../../../services/mitraService";
import { addShedToFarm, createShedRecord, loadFarms, saveFarm, type SavedFarm } from "../../../services/localRecords";
import { useAuthStore } from "../../../store/useAuthStore";
import { formatMitraUserMessage } from "../../../utils/apiErrors";
import {
  confirmDestructive,
  confirmPermanentDelete,
  confirmPurgeShedExportOffer,
} from "../../../utils/confirmDialog";
import { useLanguage } from "../../../utils/i18n";
import {
  ADD_FARM_ENABLED_FARM_TYPE,
  FALLBACK_FARM_TYPE_OPTIONS,
  recordBookSubtitleKey,
  withAddFarmTypeAvailability,
} from "../../../utils/mitraFarmTypes";
import { layerFlockPayloadFromForm, type LayerFlockFormState } from "../../../utils/layerFlockSetup";
import { canDeleteMitra, canWriteMitra } from "../../../utils/permissions";

export default function FarmRecordsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ addFarm?: string; farmId?: string }>();
  const { width, sidebarVisible } = useAppLayout();
  const { colors, isDark } = useAppTheme();
  const pageBg = pageToneColor("green", isDark, colors.page);
  const { t, n } = useLanguage();
  const user = useAuthStore((state) => state.user);
  const userId = user?.id;
  const role = user?.role;
  const isCustomer = role === "customer";
  const liveApi = useLiveMarketApiEnabled(!isCustomer);
  const mitraPurchased = user?.mitraPurchased !== false;
  const canWrite = canWriteMitra(user?.backendRole, user?.permissions, mitraPurchased);
  const canDelete = canDeleteMitra(user?.backendRole, user?.permissions, mitraPurchased);
  const phone = user?.phone?.replace(/\D/g, "") ?? "";
  const farmTypesQuery = useMitraFarmTypes(liveApi);
  const trashQuery = useMitraTrashedUnits(liveApi && canDelete);
  const farmTrashQuery = useMitraTrashedFarms(liveApi && canDelete);
  const deleteUnit = useDeleteMitraUnit();
  const restoreUnit = useRestoreMitraUnit();
  const purgeUnit = usePurgeMitraUnit();
  const restoreFarmProfile = useRestoreMitraFarm();
  const purgeFarmProfileMutation = usePurgeMitraFarm();
  const [billHistoryUnit, setBillHistoryUnit] = useState<TrashedFarmUnit | null>(null);
  const billHistoryQuery = useMitraBilling(billHistoryUnit?.id, liveApi && Boolean(billHistoryUnit));
  const billHistoryInvoices = useMemo(() => {
    const items = billHistoryQuery.data?.items ?? [];
    const map = new Map<string, { buyer: string; balance: number; voided: boolean }>();
    for (const row of items) {
      const key = row.invoice_no;
      const prev = map.get(key);
      const bal = Number(row.balance_inr ?? 0);
      const voided = Boolean(row.voided_at);
      if (!prev) {
        map.set(key, { buyer: row.buyer, balance: bal, voided });
      } else {
        prev.balance += bal;
        prev.voided = prev.voided && voided;
      }
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [billHistoryQuery.data?.items]);
  const queryClient = useQueryClient();
  const refreshBillingFarms = () => {
    void queryClient.invalidateQueries({ queryKey: ["mitra", "farms"] });
    void queryClient.invalidateQueries({ queryKey: ["mitra", "units"] });
  };
  const refetchTrashQueries = useCallback(async () => {
    if (!liveApi || !canDelete) return;
    await Promise.all([
      queryClient.refetchQueries({ queryKey: ["mitra", "units", "trash"] }),
      queryClient.refetchQueries({ queryKey: ["mitra", "farms", "trash"] }),
    ]);
  }, [liveApi, canDelete, queryClient]);
  const [farms, setFarms] = useState<SavedFarm[]>([]);
  const farmsCountRef = useRef(0);
  useEffect(() => {
    farmsCountRef.current = farms.length;
  }, [farms.length]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** Farms page vs sheds page for one farm (same drill-in on phone and web). */
  const [farmDetailOpen, setFarmDetailOpen] = useState(false);
  const [farmOpen, setFarmOpen] = useState(false);
  const [shedOpen, setShedOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [farmName, setFarmName] = useState("");
  const [farmType, setFarmType] = useState<FarmUnitType>("layer");
  const [place, setPlace] = useState("");
  const [stateName, setStateName] = useState(user?.state ?? "");
  const [district, setDistrict] = useState(user?.district ?? "");
  const [tehsil, setTehsil] = useState(user?.tehsil ?? "");
  const [pincode, setPincode] = useState(user?.pincode ?? "");
  const [addressLine1, setAddressLine1] = useState("");
  const [contactPhone, setContactPhone] = useState(phone.length >= 10 ? phone.slice(-10) : "");
  const [shedName, setShedName] = useState("");
  const [birds, setBirds] = useState("");
  const [age, setAge] = useState("");
  const [eggs, setEggs] = useState("");
  const [note, setNote] = useState("");
  const [flockForm, setFlockForm] = useState<LayerFlockFormState>(() => resetLayerFlockForm());
  const pagePadding = width < 480 ? 12 : sidebarVisible ? 14 : 18;
  const contentWidth = Math.max(0, width - pagePadding * 2);
  const farmColumns = width >= 900 ? 3 : width >= 560 ? 2 : 1;
  const shedColumns = width >= 900 ? 3 : width >= 560 ? 2 : 1;
  const maxUnits = farmTypesQuery.data?.max_units_per_owner ?? 10;
  const typeOptions = useMemo(() => {
    const items = farmTypesQuery.data?.items;
    if (items?.length) {
      return items.map((item) => ({
        value: item.value,
        supportsDailyRecords: item.supports_daily_records,
      }));
    }
    return FALLBACK_FARM_TYPE_OPTIONS;
  }, [farmTypesQuery.data?.items]);
  const addFarmTypeOptions = useMemo(() => withAddFarmTypeAvailability(typeOptions), [typeOptions]);
  const addShedTypeOptions = useMemo(() => withAddFarmTypeAvailability(typeOptions), [typeOptions]);

  const prefillFarmLocation = useCallback(() => {
    setStateName(user?.state ?? "");
    setDistrict(user?.district ?? "");
    setTehsil(user?.tehsil ?? "");
    setPincode(user?.pincode ?? "");
    setContactPhone(phone.length >= 10 ? phone.slice(-10) : "");
  }, [phone, user?.district, user?.pincode, user?.state, user?.tehsil]);

  const openAddFarmModal = useCallback(() => {
    setFarmType(ADD_FARM_ENABLED_FARM_TYPE);
    setAddressLine1("");
    setFlockForm(resetLayerFlockForm());
    prefillFarmLocation();
    setFarmOpen(true);
  }, [prefillFarmLocation]);

  useEffect(() => {
    if (typeOptions.length && !typeOptions.some((item) => item.value === farmType)) {
      setFarmType(typeOptions[0].value);
    }
  }, [typeOptions, farmType]);
  const fieldStyle = {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    color: colors.ink,
    fontFamily: "Poppins_500Medium",
    backgroundColor: colors.cardSoft,
  } as const;
  const selected = farms.find((farm) => farm.id === selectedId) ?? null;
  const trashedFarmProfiles = farmTrashQuery.data?.items ?? [];
  const trashedShedsForSelectedFarm = useMemo(
    () => (trashQuery.data?.items ?? []).filter((unit) => unit.farm_id === selectedId),
    [trashQuery.data?.items, selectedId],
  );
  const trashedShedCountByFarmId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const unit of trashQuery.data?.items ?? []) {
      counts.set(unit.farm_id, (counts.get(unit.farm_id) ?? 0) + 1);
    }
    return counts;
  }, [trashQuery.data?.items]);

  const openFarmDetail = useCallback(
    (farmId: string) => {
      setSelectedId(farmId);
      setFarmDetailOpen(true);
      void refetchTrashQueries();
    },
    [refetchTrashQueries],
  );

  const closeFarmDetail = useCallback(() => {
    setFarmDetailOpen(false);
  }, []);

  const refresh = useCallback(async () => {
    if (!userId || isCustomer) return;
    if (farmsCountRef.current === 0) setLoading(true);
    setError("");
    try {
      const next = liveApi ? await loadMitraFarms() : await loadFarms(userId);
      setFarms(next);
      await refetchTrashQueries();
      setSelectedId((current) => {
        if (current && next.some((farm) => farm.id === current)) return current;
        setFarmDetailOpen(false);
        return null;
      });
    } catch (err) {
      setError(formatMitraUserMessage(err, t));
      setFarms([]);
      setFarmDetailOpen(false);
    } finally {
      setLoading(false);
    }
  }, [userId, isCustomer, liveApi, refetchTrashQueries, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  useEffect(() => {
    if (params.addFarm === "1" && (canWrite || !liveApi)) {
      openAddFarmModal();
    }
  }, [params.addFarm, canWrite, liveApi, openAddFarmModal]);

  useEffect(() => {
    if (typeof params.farmId === "string" && params.farmId && farms.some((f) => f.id === params.farmId)) {
      openFarmDetail(params.farmId);
    }
  }, [params.farmId, farms, openFarmDetail]);

  const farmTypeLabel = (value?: string) => {
    if (!value) return "";
    const english = FARM_TYPE_LABELS[value as FarmUnitType] ?? value;
    return t(english);
  };

  const createFarm = async () => {
    if (!userId) return;
    if (!farmName.trim()) {
      setError(`${t("Fill the required fields")}: ${t("Farm name")}.`);
      return;
    }
    if (liveApi && !canWrite) {
      setError(
        mitraPurchased === false
          ? t("Farm Mitra requires an active plan. Purchase a plan to add farm units.")
          : t("Farm Mitra needs owner access. Sign in as a poultry owner or ask support to enable mitra permissions."),
      );
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (liveApi) {
        if (farms.length >= maxUnits) {
          setError(`${t("Maximum farm units reached")}: ${n(maxUnits)}`);
          setSaving(false);
          return;
        }
        const pin = pincode.trim();
        const phoneDigits = contactPhone.replace(/\D/g, "");
        const birds = Number.parseInt(flockForm.birds.trim(), 10);
        const missing: string[] = [];
        if (!flockForm.birds.trim() || !Number.isFinite(birds) || birds < 1) missing.push(t("Number of birds"));
        if (!flockForm.milestone) missing.push(t("Date type"));
        if (!/^\d{4}-\d{2}-\d{2}$/.test(flockForm.date.trim())) missing.push(t("Date"));
        if (!phoneDigits) missing.push(t("Contact phone"));
        else if (phoneDigits.length < 10) missing.push(t("Contact phone (10 digits)"));
        if (!stateName.trim()) missing.push(t("State"));
        if (!district.trim()) missing.push(t("District"));
        if (pin && !/^[1-9][0-9]{5}$/.test(pin)) missing.push(t("Pincode (6 digits)"));
        if (missing.length) {
          setError(`${t("Fill the required fields")}: ${missing.join(", ")}.`);
          setSaving(false);
          return;
        }
        const flockPayload = layerFlockPayloadFromForm(flockForm);
        const farm = await createMitraFarmUnit({
          name: farmName.trim(),
          farm_type: ADD_FARM_ENABLED_FARM_TYPE,
          contact_phone: contactPhone.trim(),
          state: stateName.trim(),
          district: district.trim(),
          tehsil: tehsil.trim() || undefined,
          village_city: (tehsil.trim() || district.trim()) || undefined,
          pincode: pin || undefined,
          address_line1: addressLine1.trim() || undefined,
          ...flockPayload,
        });
        setFarms((current) => [...current, farm]);
        void queryClient.invalidateQueries({ queryKey: ["mitra"] });
        openFarmDetail(farm.id);
      } else {
        const farm: SavedFarm = {
          id: `farm-${Date.now()}`,
          userId,
          name: farmName.trim(),
          place: place.trim(),
          source: "user",
          farmType: ADD_FARM_ENABLED_FARM_TYPE,
          sheds: [],
        };
        await saveFarm(farm);
        setFarms((current) => [...current, farm]);
        void queryClient.invalidateQueries({ queryKey: ["mitra"] });
        openFarmDetail(farm.id);
      }
      setFarmName("");
      setFarmType(ADD_FARM_ENABLED_FARM_TYPE);
      setPlace("");
      setAddressLine1("");
      setFlockForm(resetLayerFlockForm());
      prefillFarmLocation();
      setFarmOpen(false);
    } catch (err) {
      setError(formatMitraUserMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  const moveFarmToTrash = async (farm: SavedFarm) => {
    if (!liveApi || !canDelete) return;
    if (farm.sheds.length > 0) {
      setError(t("Trash each shed first. After that, delete sheds forever in Trash, then delete the farm."));
      return;
    }
    const ok = await confirmDestructive({
      title: t("Move farm to trash?"),
      message: `${farm.name}\n\n${t("This removes only the farm profile (no sheds). Restore within 30 days from Trash.")}`,
      confirmLabel: t("Move to trash"),
    });
    if (!ok) return;
    setError("");
    try {
      await deleteMitraFarmById(farm.id);
      if (selectedId === farm.id) {
        setSelectedId(null);
        setFarmDetailOpen(false);
      }
      await refresh();
      await farmTrashQuery.refetch();
    } catch (err) {
      setError(formatMitraUserMessage(err, t));
    }
  };

  const moveShedToTrash = async (farmNameLabel: string, shedId: string, shedName: string) => {
    if (!liveApi || !canDelete) return;
    const ok = await confirmDestructive({
      title: t("Move shed to trash?"),
      message: `${farmNameLabel} · ${shedName}\n\n${t("Bills already saved for this shed stay with it. You cannot add a new bill while it is in Trash. Restore within 30 days and those bills come back.")}`,
      confirmLabel: t("Move to trash"),
    });
    if (!ok) return;
    setError("");
    try {
      await deleteUnit.mutateAsync(shedId);
      await refresh();
      await trashQuery.refetch();
    } catch (err) {
      setError(formatMitraUserMessage(err, t));
    }
  };

  const restoreShed = async (unitId: string) => {
    if (!canDelete) return;
    setError("");
    try {
      await restoreUnit.mutateAsync(unitId);
      await refresh();
      await trashQuery.refetch();
    } catch (err) {
      setError(formatMitraUserMessage(err, t));
    }
  };

  const purgeShed = async (unit: TrashedFarmUnit) => {
    if (!canDelete) return;
    const label = unit.farm_name ? `${unit.farm_name} · ${unit.name}` : unit.name;
    const notifyExported = (msg: string) => {
      if (Platform.OS === "web") window.alert(msg);
      else Alert.alert(t("Record exported"), msg);
    };
    for (;;) {
      const choice = await confirmPurgeShedExportOffer({
        title: t("Delete shed forever?"),
        message: `${label}\n\n${t(
          "Permanent delete removes flock records only when this shed has no Bill Book invoices. If you issued bills, restore the shed to collect or cancel them, or leave it in Trash. Download the flock-book PDF first if you need a copy.",
        )}`,
        pdfLabel: t("Download PDF"),
        deleteLabel: t("Delete without saving"),
        cancelLabel: t("Cancel"),
      });
      if (choice === "cancel") return;
      if (choice === "pdf") {
        setError("");
        try {
          await exportMitraUnitFlockRecord(unit, unit.farm_name);
          notifyExported(
            t("Full flock-book PDF downloaded (same as Open PDF). Delete the shed when ready, or download again."),
          );
        } catch (err) {
          setError(formatMitraUserMessage(err, t));
        }
        continue;
      }
      if (choice !== "delete") continue;
      const ok = await confirmPermanentDelete({
        title: t("Delete shed forever?"),
        message: `${label}\n\n${t("Final step: this permanently removes the shed, flock records, and bills. This cannot be undone.")}`,
        confirmLabel: t("Delete forever"),
      });
      if (!ok) continue;
      setError("");
      setSaving(true);
      try {
        await purgeUnit.mutateAsync(unit.id);
        await trashQuery.refetch();
        await farmTrashQuery.refetch();
        await refresh();
        refreshBillingFarms();
      } catch (err) {
        setError(formatMitraUserMessage(err, t));
      } finally {
        setSaving(false);
      }
      return;
    }
  };

  const restoreFarmProfileFromTrash = async (farmId: string) => {
    if (!canDelete) return;
    setError("");
    try {
      await restoreFarmProfile.mutateAsync(farmId);
      await refresh();
      await farmTrashQuery.refetch();
    } catch (err) {
      setError(formatMitraUserMessage(err, t));
    }
  };

  const purgeFarmProfileFromTrash = async (farmId: string, farmNameLabel: string) => {
    if (!canDelete) return;
    const ok = await confirmPermanentDelete({
      title: t("Delete farm forever?"),
      message: `${farmNameLabel}\n\n${t("This cannot be undone.")}`,
      confirmLabel: t("Delete forever"),
    });
    if (!ok) return;
    setError("");
    try {
      await purgeFarmProfileMutation.mutateAsync(farmId);
      await farmTrashQuery.refetch();
    } catch (err) {
      setError(formatMitraUserMessage(err, t));
    }
  };

  const createShed = async () => {
    if (!userId || !selected) return;
    if (liveApi) {
      if (!canWrite) {
        setNote("Farm Mitra needs owner access to add sheds.");
        return;
      }
      const shedBirds = Number.parseInt(flockForm.birds.trim(), 10);
      const shedMissing: string[] = [];
      if (!flockForm.birds.trim() || !Number.isFinite(shedBirds) || shedBirds < 1) shedMissing.push(t("Number of birds"));
      if (!flockForm.milestone) shedMissing.push(t("Date type"));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(flockForm.date.trim())) shedMissing.push(t("Date"));
      if (shedMissing.length) {
        setError(`${t("Fill the required fields")}: ${shedMissing.join(", ")}.`);
        return;
      }
      setSaving(true);
      setNote("");
      setError("");
      try {
        const flockPayload = layerFlockPayloadFromForm(flockForm);
        const next = await addMitraShedToFarm(selected.id, {
          farm_type: ADD_FARM_ENABLED_FARM_TYPE,
          ...flockPayload,
        });
        setFarms((current) => current.map((farm) => (farm.id === next.id ? next : farm)));
        void queryClient.invalidateQueries({ queryKey: ["mitra"] });
        setSelectedId(next.id);
        setBirds("");
        setFlockForm(resetLayerFlockForm());
        setShedOpen(false);
      } catch (err) {
        setError(formatMitraUserMessage(err, t));
      } finally {
        setSaving(false);
      }
      return;
    }
    if (!shedName.trim() || !birds.trim()) {
      setNote("Enter the shed name and number of birds.");
      return;
    }
    const shed = createShedRecord({
      name: shedName,
      birds,
      age,
      eggs,
    });
    const next = await addShedToFarm(selected, shed);
    setFarms((current) => current.map((farm) => (farm.id === next.id ? next : farm)));
    setSelectedId(next.id);
    setShedName("");
    setBirds("");
    setAge("");
    setEggs("");
    setNote("");
    setShedOpen(false);
  };

  const openRecordBook = (farm: SavedFarm, shedId?: string) => {
    const shed = shedId ? farm.sheds.find((s) => s.id === shedId) : farm.sheds[0];
    if (!shed) return;
    router.push(
      `/(tabs)/(farm)/shed-book?farmId=${encodeURIComponent(farm.id)}&shedId=${encodeURIComponent(shed.id)}` as Href,
    );
  };

  const showShedPage = farmDetailOpen && !!selected;
  const showFarmPage = !showShedPage;
  const farmColWidth = farmColumns === 3 ? "33.333%" : farmColumns === 2 ? "50%" : "100%";
  const shedColWidth = shedColumns === 3 ? "33.333%" : shedColumns === 2 ? "50%" : "100%";
  const openAddShed = () => {
    setNote("");
    setError("");
    setFarmType(ADD_FARM_ENABLED_FARM_TYPE);
    setFlockForm(resetLayerFlockForm());
    setShedOpen(true);
  };

  return (
    <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: pageBg }}>
      <ScrollView contentContainerStyle={{ padding: pagePadding, paddingBottom: 28 }}>
        <View style={{ width: contentWidth || "100%", maxWidth: "100%", alignSelf: "center" }}>
          <ModuleHeader
            title={isCustomer ? "Farm" : "My Farm"}
            subtitle={
              isCustomer
                ? "Farm management tools are available to Poultry Owner accounts."
                : showShedPage
                  ? "Active sheds below · trashed sheds at the top (restore or delete forever)"
                  : "Tap a farm for sheds · trashed farm profiles listed under Trashed farms"
            }
            tone="green"
          />

          {isCustomer ? (
            <EmptyState
              description="You can explore products and book services from the other sections."
              icon="information-circle-outline"
              title="This section is for farm owners"
              tone="green"
            />
          ) : (
            <>
              {liveApi && !mitraPurchased && showFarmPage ? (
                <Text style={{ marginBottom: 12, color: "#B45309", fontFamily: "Poppins_500Medium", fontSize: 13 }}>
                  {t("Farm Mitra requires an active plan. Purchase a plan to add farm units.")}
                </Text>
              ) : null}

              {error ? (
                <StatusBanner
                  message={error}
                  onDismiss={() => setError("")}
                  style={{ marginBottom: 12 }}
                  variant="error"
                />
              ) : null}

              {showFarmPage ? (
                <>
                  <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4, marginBottom: 12 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
                        {t("Farms")}
                      </Text>
                      {liveApi ? (
                        <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                          {n(farms.length)} {t("farms")} · {n(farms.reduce((sum, f) => sum + f.sheds.length, 0))} /{" "}
                          {n(maxUnits)} {t("sheds")}
                        </Text>
                      ) : null}
                    </View>
                    {canWrite || !liveApi ? (
                      <Pressable
                        accessibilityLabel={t("Add a farm")}
                        onPress={openAddFarmModal}
                        style={{
                          width: 44,
                          height: 44,
                          alignItems: "center",
                          justifyContent: "center",
                          borderRadius: 14,
                          backgroundColor: "#15803D",
                        }}
                      >
                        <Ionicons color="#FFFFFF" name="add" size={26} />
                      </Pressable>
                    ) : null}
                  </View>

                  {farms.length === 0 && loading ? (
                    <ActivityIndicator color={colors.ink} style={{ marginVertical: 18 }} />
                  ) : null}

                  {farms.length === 0 && !loading ? (
                    <EmptyState
                      description={
                        liveApi
                          ? mitraPurchased
                            ? "Add your first farm unit to start daily records and billing."
                            : "Purchase a Farm Mitra plan to register farm units."
                          : "Add a farm to begin flock records."
                      }
                      icon="leaf-outline"
                      title="No farms yet"
                      tone="green"
                    />
                  ) : null}

                  {farms.length > 0 ? (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 }}>
                      {farms.map((farm) => {
                        const typeLabel = farmTypeLabel(farm.farmType);
                        return (
                          <View key={farm.id} style={{ width: farmColWidth, padding: 6 }}>
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => openFarmDetail(farm.id)}
                              style={{
                                minHeight: 92,
                                flexDirection: "row",
                                alignItems: "center",
                                borderWidth: 1,
                                borderColor: colors.line,
                                borderRadius: 18,
                                backgroundColor: colors.card,
                                padding: 12,
                              }}
                            >
                              <PictureSymbol name="barn" size={56} />
                              <View style={{ flex: 1, minWidth: 0, marginLeft: 12 }}>
                                <Text
                                  numberOfLines={1}
                                  style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 16 }}
                                >
                                  {farm.name}
                                </Text>
                                <Text
                                  style={{
                                    marginTop: 2,
                                    color: colors.muted,
                                    fontFamily: "Poppins_400Regular",
                                    fontSize: 13,
                                  }}
                                >
                                  {[
                                    typeLabel,
                                    farm.place || t("No place set"),
                                    `${n(farm.sheds.length)} ${t("Sheds")}`,
                                    (trashedShedCountByFarmId.get(farm.id) ?? 0) > 0
                                      ? `${n(trashedShedCountByFarmId.get(farm.id)!)} ${t("in trash")}`
                                      : "",
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </Text>
                              </View>
                              <Ionicons color={colors.muted} name="chevron-forward" size={20} />
                              {liveApi && canDelete ? (
                                <Pressable
                                  accessibilityLabel={
                                    farm.sheds.length > 0
                                      ? t("Remove sheds before deleting farm")
                                      : t("Move farm to trash")
                                  }
                                  disabled={farm.sheds.length > 0}
                                  hitSlop={8}
                                  onPress={(event) => {
                                    event.stopPropagation?.();
                                    void moveFarmToTrash(farm);
                                  }}
                                  style={{
                                    width: 36,
                                    height: 36,
                                    marginLeft: 4,
                                    alignItems: "center",
                                    justifyContent: "center",
                                    borderRadius: 10,
                                    backgroundColor:
                                      farm.sheds.length > 0
                                        ? colors.cardSoft
                                        : isDark
                                          ? colors.cardSoft
                                          : "#FEF2F2",
                                    opacity: farm.sheds.length > 0 ? 0.45 : 1,
                                  }}
                                >
                                  <Ionicons color="#B91C1C" name="trash-outline" size={18} />
                                </Pressable>
                              ) : null}
                            </Pressable>
                          </View>
                        );
                      })}
                    </View>
                  ) : null}

                  {liveApi && canDelete && trashedFarmProfiles.length > 0 ? (
                    <View style={{ marginTop: 28 }}>
                      <Text style={{ marginBottom: 8, color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
                        {t("Trashed farms")}
                      </Text>
                      <Text style={{ marginBottom: 12, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 13 }}>
                        {t("Farm profiles only (no sheds). Restore within 30 days or delete forever.")}
                      </Text>
                      {trashedFarmProfiles.map((farm) => (
                        <View
                          key={farm.id}
                          style={{
                            marginBottom: 10,
                            borderRadius: 16,
                            borderWidth: 1,
                            borderColor: colors.line,
                            backgroundColor: colors.card,
                            padding: 14,
                          }}
                        >
                          <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 15 }}>
                            {farm.name}
                          </Text>
                          <Text style={{ marginTop: 4, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                            {t("Farm profile")} · {[farm.village_city, farm.district].filter(Boolean).join(", ")}
                          </Text>
                          <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                            <Pressable
                              onPress={() => void restoreFarmProfileFromTrash(farm.id)}
                              style={{
                                flex: 1,
                                minHeight: 40,
                                alignItems: "center",
                                justifyContent: "center",
                                borderRadius: 12,
                                backgroundColor: "#15803D",
                              }}
                            >
                              <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>
                                {t("Restore")}
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => void purgeFarmProfileFromTrash(farm.id, farm.name)}
                              style={{
                                flex: 1,
                                minHeight: 40,
                                alignItems: "center",
                                justifyContent: "center",
                                borderRadius: 12,
                                borderWidth: 1,
                                borderColor: "#FECACA",
                                backgroundColor: isDark ? colors.cardSoft : "#FEF2F2",
                              }}
                            >
                              <Text style={{ color: "#B91C1C", fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>
                                {t("Delete forever")}
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </>
              ) : null}

              {showShedPage && selected ? (
                <>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      marginTop: 4,
                      marginBottom: 12,
                      gap: 8,
                    }}
                  >
                    <Pressable
                      accessibilityLabel={t("Back to farms")}
                      hitSlop={8}
                      onPress={closeFarmDetail}
                      style={{
                        width: 40,
                        height: 40,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 12,
                        backgroundColor: colors.cardSoft,
                      }}
                    >
                      <Ionicons color={colors.primary} name="chevron-back" size={22} />
                    </Pressable>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        numberOfLines={1}
                        style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 18 }}
                      >
                        {selected.name}
                      </Text>
                      <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                        {n(selected.sheds.length)} {t("Sheds")}
                        {selected.farmType ? ` · ${farmTypeLabel(selected.farmType)}` : ""}
                      </Text>
                    </View>
                    {canWrite || !liveApi ? (
                      <Pressable
                        accessibilityLabel={t("Add shed")}
                        onPress={openAddShed}
                        style={{
                          minHeight: 40,
                          flexDirection: "row",
                          alignItems: "center",
                          borderRadius: 12,
                          backgroundColor: isDark ? colors.headerBg : "#0B2A5B",
                          paddingHorizontal: 12,
                        }}
                      >
                        <Ionicons color="#FFFFFF" name="add" size={18} />
                        <Text
                          style={{
                            marginLeft: 4,
                            color: "#FFFFFF",
                            fontFamily: "Poppins_600SemiBold",
                            fontSize: 13,
                          }}
                        >
                          {t("Add shed")}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>

                  {liveApi && canDelete && trashedShedsForSelectedFarm.length > 0 ? (
                    <View style={{ marginBottom: 20 }}>
                      <Text style={{ marginBottom: 8, color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
                        {t("Trashed sheds")}
                      </Text>
                      <Text style={{ marginBottom: 12, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 13 }}>
                        {t(
                          "Bills on trashed sheds are kept for audit (view Bill history). Restore to collect or cancel open dues. Permanent delete works only when no invoices were ever issued.",
                        )}
                      </Text>
                      {trashedShedsForSelectedFarm.map((unit) => (
                        <View
                          key={unit.id}
                          style={{
                            marginBottom: 10,
                            borderRadius: 16,
                            borderWidth: 1,
                            borderColor: "#FECACA",
                            backgroundColor: isDark ? colors.cardSoft : "#FFF7F7",
                            padding: 14,
                          }}
                        >
                          <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 15 }}>{unit.name}</Text>
                          <Text style={{ marginTop: 4, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                            {farmTypeLabel(unit.farm_type)}
                            {unit.hatch_date ? ` · ${t("Hatch")} ${unit.hatch_date}` : ""}
                          </Text>
                          <Pressable
                            onPress={() => setBillHistoryUnit(unit)}
                            style={{
                              marginTop: 12,
                              minHeight: 40,
                              alignItems: "center",
                              justifyContent: "center",
                              borderRadius: 12,
                              borderWidth: 1,
                              borderColor: colors.border,
                              backgroundColor: colors.card,
                            }}
                          >
                            <Text style={{ color: colors.primary, fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>
                              {t("Bill history")}
                            </Text>
                          </Pressable>
                          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                            <Pressable
                              onPress={() => void restoreShed(unit.id)}
                              style={{
                                flex: 1,
                                minHeight: 40,
                                alignItems: "center",
                                justifyContent: "center",
                                borderRadius: 12,
                                backgroundColor: "#15803D",
                              }}
                            >
                              <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>
                                {t("Restore")}
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => void purgeShed(unit)}
                              style={{
                                flex: 1,
                                minHeight: 40,
                                alignItems: "center",
                                justifyContent: "center",
                                borderRadius: 12,
                                borderWidth: 1,
                                borderColor: "#FECACA",
                                backgroundColor: isDark ? colors.cardSoft : "#FEF2F2",
                              }}
                            >
                              <Text style={{ color: "#B91C1C", fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>
                                {t("Delete forever")}
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  {selected.sheds.length === 0 && trashedShedsForSelectedFarm.length === 0 ? (
                    <EmptyState
                      description="Add a shed to start daily records for this farm."
                      icon="home-outline"
                      title="No sheds yet"
                      tone="green"
                    />
                  ) : selected.sheds.length === 0 ? null : (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 }}>
                      {selected.sheds.map((shed) => (
                        <View key={shed.id} style={{ width: shedColWidth, padding: 6 }}>
                          <Pressable
                            onPress={() => openRecordBook(selected, shed.id)}
                            style={{
                              borderRadius: 18,
                              backgroundColor: colors.card,
                              borderWidth: 1,
                              borderColor: colors.line,
                              padding: 14,
                            }}
                          >
                            {liveApi && canDelete ? (
                              <Pressable
                                accessibilityLabel={t("Move shed to trash")}
                                hitSlop={8}
                                onPress={(event) => {
                                  event.stopPropagation?.();
                                  void moveShedToTrash(selected.name, shed.id, shed.name);
                                }}
                                style={{
                                  position: "absolute",
                                  top: 10,
                                  right: 10,
                                  width: 34,
                                  height: 34,
                                  alignItems: "center",
                                  justifyContent: "center",
                                  borderRadius: 10,
                                  backgroundColor: isDark ? colors.cardSoft : "#FEF2F2",
                                  zIndex: 1,
                                }}
                              >
                                <Ionicons color="#B91C1C" name="trash-outline" size={16} />
                              </Pressable>
                            ) : null}
                            <PictureSymbol name="chicken" size={64} />
                            <Text
                              style={{
                                marginTop: 10,
                                color: colors.primary,
                                fontFamily: "Poppins_700Bold",
                                fontSize: 16,
                              }}
                            >
                              {shed.name}
                            </Text>
                            <View style={{ marginTop: 10, gap: 6 }}>
                              {[
                                ["Live birds", shed.birds || "0"],
                                ["Age", shed.age],
                                ["Egg count", shed.eggs],
                                ["Mortality", shed.mortality],
                              ].map(([label, value]) => (
                                <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", borderRadius: 10, backgroundColor: colors.cardSoft, paddingHorizontal: 10, paddingVertical: 8 }}>
                                  <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 13 }}>{t(label)}</Text>
                                  <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 13 }}>{value ? n(value) : "—"}</Text>
                                </View>
                              ))}
                            </View>
                            <Text
                              style={{
                                marginTop: 6,
                                color: colors.muted,
                                fontFamily: "Poppins_500Medium",
                                fontSize: 11,
                              }}
                            >
                              {t("Open record book")}
                              {liveApi && selected.farmType
                                ? ` · ${farmTypeLabel(selected.farmType)} · ${t(
                                    recordBookSubtitleKey((selected.farmType as FarmUnitType) || "layer"),
                                  )}`
                                : ` · ${n(shed.flockBook?.dailyRecords?.length ?? 0)} ${t("days")}`}
                            </Text>
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  )}
                </>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>

      <FormModal onClose={() => setFarmOpen(false)} size="large" title={t("Add a farm")} visible={farmOpen}>
        <View style={{ gap: 10 }}>
          <TextInput onChangeText={setFarmName} placeholder={t("Farm name")} placeholderTextColor="#94A3B8" style={fieldStyle} value={farmName} />
          <FarmUnitTypeSelect options={addFarmTypeOptions} value={farmType} onChange={setFarmType} />
          {liveApi ? (
            <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
              {t("Creates Shed 1 automatically")} · {t("Up to")} {n(maxUnits)} {t("sheds per account")}
            </Text>
          ) : null}
          {liveApi ? (
            <>
              <LayerFlockSetupFields fieldStyle={fieldStyle} onChange={setFlockForm} value={flockForm} />
              <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11, marginTop: 4 }}>
                {t("Farm contact and location")}
              </Text>
              <TextInput
                onChangeText={setContactPhone}
                keyboardType="phone-pad"
                placeholder={t("Contact phone")}
                placeholderTextColor="#94A3B8"
                style={fieldStyle}
                value={contactPhone}
              />
              <LocationCascade
                district={district}
                editable
                onSelect={(item) => {
                  setStateName(item.state);
                  setDistrict(item.district);
                  setTehsil(item.tehsil ?? "");
                  setPincode(item.pincode);
                }}
                pincode={pincode}
                state={stateName}
                tehsil={tehsil}
              />
              <TextInput
                onChangeText={setAddressLine1}
                placeholder={t("Delivery note (farm address, landmark)")}
                placeholderTextColor="#94A3B8"
                style={[fieldStyle, { minHeight: 56 }]}
                value={addressLine1}
              />
            </>
          ) : (
            <TextInput onChangeText={setPlace} placeholder={t("Place")} placeholderTextColor="#94A3B8" style={fieldStyle} value={place} />
          )}
          {error && farmOpen ? (
            <StatusBanner message={error} onDismiss={() => setError("")} style={{ marginBottom: 8 }} variant="error" />
          ) : null}
          <Pressable
            onPress={() => void createFarm()}
            disabled={saving}
            style={{
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 12,
              backgroundColor: "#15803D",
              opacity: saving ? 0.7 : 1,
            }}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 15 }}>{t("Save farm")}</Text>
            )}
          </Pressable>
        </View>
      </FormModal>

      <FormModal onClose={() => setShedOpen(false)} title={t("Add shed")} visible={shedOpen}>
        <View style={{ gap: 10 }}>
          {liveApi ? (
            <>
              <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                {t("Name is assigned automatically")} (Shed {n((selected?.sheds.length ?? 0) + 1)})
              </Text>
              <FarmUnitTypeSelect options={addShedTypeOptions} value={farmType} onChange={setFarmType} />
              <LayerFlockSetupFields fieldStyle={fieldStyle} onChange={setFlockForm} value={flockForm} />
            </>
          ) : (
            <>
              <TextInput onChangeText={setShedName} placeholder={t("Shed name")} placeholderTextColor="#94A3B8" style={fieldStyle} value={shedName} />
              <TextInput keyboardType="number-pad" onChangeText={setBirds} placeholder={t("Number of birds")} placeholderTextColor="#94A3B8" style={fieldStyle} value={birds} />
              <TextInput onChangeText={setAge} placeholder={t("Age")} placeholderTextColor="#94A3B8" style={fieldStyle} value={age} />
              <TextInput onChangeText={setEggs} placeholder={t("Egg count")} placeholderTextColor="#94A3B8" style={fieldStyle} value={eggs} />
            </>
          )}
          {note ? <Text style={{ color: "#B91C1C", fontFamily: "Poppins_400Regular", fontSize: 12 }}>{t(note)}</Text> : null}
          {error && shedOpen ? (
            <StatusBanner message={error} onDismiss={() => setError("")} variant="error" />
          ) : null}
          <Pressable
            onPress={() => void createShed()}
            disabled={saving}
            style={{
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 12,
              backgroundColor: "#15803D",
              opacity: saving ? 0.7 : 1,
            }}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 15 }}>{t("Save shed")}</Text>
            )}
          </Pressable>
        </View>
      </FormModal>

      <Modal
        animationType="slide"
        onRequestClose={() => setBillHistoryUnit(null)}
        transparent
        visible={Boolean(billHistoryUnit)}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "flex-end",
            backgroundColor: "rgba(0,0,0,0.45)",
          }}
        >
          <View
            style={{
              maxHeight: "70%",
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              backgroundColor: colors.card,
              padding: 20,
            }}
          >
            <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
              {t("Bill history")}
            </Text>
            {billHistoryUnit ? (
              <Text style={{ marginTop: 4, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 13 }}>
                {billHistoryUnit.name}
                {billHistoryUnit.farm_name ? ` · ${billHistoryUnit.farm_name}` : ""}
              </Text>
            ) : null}
            <Text style={{ marginTop: 8, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
              {t("Read-only. Restore this shed in Bill Book to collect payment or cancel an invoice.")}
            </Text>
            {billHistoryQuery.isLoading ? (
              <ActivityIndicator style={{ marginTop: 24 }} />
            ) : billHistoryInvoices.length === 0 ? (
              <Text style={{ marginTop: 20, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 14 }}>
                {t("No invoices on this shed.")}
              </Text>
            ) : (
              <ScrollView style={{ marginTop: 16 }} contentContainerStyle={{ paddingBottom: 12 }}>
                {billHistoryInvoices.map(([invoiceNo, row]) => (
                  <View
                    key={invoiceNo}
                    style={{
                      marginBottom: 10,
                      padding: 12,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}
                  >
                    <Text style={{ color: colors.primary, fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>
                      {invoiceNo}
                    </Text>
                    <Text style={{ marginTop: 4, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                      {row.buyer}
                      {row.voided ? ` · ${t("Cancelled")}` : ""}
                      {!row.voided && row.balance > 0 ? ` · ${t("Due")} ₹${n(row.balance)}` : ""}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            )}
            <Pressable
              onPress={() => setBillHistoryUnit(null)}
              style={{
                marginTop: 8,
                minHeight: 44,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 12,
                backgroundColor: colors.primary,
              }}
            >
              <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 15 }}>{t("Close")}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
