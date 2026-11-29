import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { EmptyState } from "../../../components/ui/EmptyState";
import { FormModal } from "../../../components/ui/FormModal";
import { ModuleHeader } from "../../../components/ui/ModuleHeader";
import { pageToneColor } from "../../../components/ui/SectionTitle";
import { ModuleOption } from "../../../components/ui/ModuleOption";
import { PictureSymbol } from "../../../components/ui/PictureSymbol";
import { useAppLayout } from "../../../hooks/useAppLayout";
import { useAppTheme } from "../../../hooks/useAppTheme";
import { useLiveMarketApiEnabled } from "../../../hooks/useMarketDemoMode";
import { FarmUnitTypeSelect } from "../../../components/farm/FarmUnitTypeSelect";
import { useMitraFarmTypes } from "../../../hooks/useMitra";
import {
  createMitraFarmUnit,
  loadMitraFarmsWithMeta,
} from "../../../services/mitraFarmAdapter";
import { addShedToFarm, createShedRecord, loadFarms, saveFarm, type SavedFarm } from "../../../services/localRecords";
import {
  deleteFarmUnit,
  listTrashedFarmUnits,
  purgeFarmUnit,
  restoreFarmUnit,
  type FarmUnitTrashItem,
  type FarmUnitType,
} from "../../../services/mitraService";
import { useAuthStore } from "../../../store/useAuthStore";
import { formatMitraUserMessage } from "../../../utils/apiErrors";
import { useLanguage } from "../../../utils/i18n";
import {
  birdsPlacedFieldForType,
  FALLBACK_FARM_TYPE_OPTIONS,
  FALLBACK_MAX_FARM_UNITS,
  farmTypeLabelKey,
  type FarmTypeOption,
} from "../../../utils/mitraFarmTypes";
import { LocationCascade } from "../../../components/profile/LocationCascade";
import { confirmDestructive, confirmPermanentDelete } from "../../../utils/confirmDialog";
import { canReadMitra, canWriteMitra, isInternalAccount } from "../../../utils/permissions";

export default function FarmRecordsScreen() {
  const router = useRouter();
  const { width } = useAppLayout();
  const { colors, isDark } = useAppTheme();
  const pageBg = pageToneColor("green", isDark, colors.page);
  const { t, n } = useLanguage();
  const user = useAuthStore((state) => state.user);
  const userId = user?.id;
  const role = user?.role;
  const isCustomer = role === "customer";
  const liveApi = useLiveMarketApiEnabled(!isCustomer);
  const mitraPurchased = user?.mitraPurchased !== false;
  const mitraRead = canReadMitra(user?.backendRole, user?.permissions, mitraPurchased);
  /** Poultry owner (`user` / `farm_owner`): add, edit, remove, restore own units. */
  const mitraWrite = canWriteMitra(user?.backendRole, user?.permissions, mitraPurchased);
  const [trashedUnits, setTrashedUnits] = useState<FarmUnitTrashItem[]>([]);
  const farmTypesQuery = useMitraFarmTypes(liveApi && mitraRead);
  const phone = user?.phone?.replace(/\D/g, "") ?? "";
  const [farms, setFarms] = useState<SavedFarm[]>([]);
  const [unitTotal, setUnitTotal] = useState(0);
  const [maxUnits, setMaxUnits] = useState(FALLBACK_MAX_FARM_UNITS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [farmOpen, setFarmOpen] = useState(false);
  const [shedOpen, setShedOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [farmName, setFarmName] = useState("");
  const [place, setPlace] = useState("");
  const [stateName, setStateName] = useState(user?.state ?? "");
  const [district, setDistrict] = useState(user?.district ?? "");
  const [tehsil, setTehsil] = useState(user?.tehsil ?? "");
  const [pincode, setPincode] = useState(user?.pincode ?? "");
  const [addressLine, setAddressLine] = useState("");
  const [contactPhone, setContactPhone] = useState(phone.length >= 10 ? phone.slice(-10) : "");
  const [birdsPlaced, setBirdsPlaced] = useState("");
  const [farmType, setFarmType] = useState<FarmUnitType | null>(null);
  const [shedName, setShedName] = useState("");
  const [birds, setBirds] = useState("");
  const [age, setAge] = useState("");
  const [eggs, setEggs] = useState("");
  const [note, setNote] = useState("");
  const columns = width >= 900 ? 3 : width >= 560 ? 2 : 1;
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
  const selected = farms.find((farm) => farm.id === selectedId) ?? farms[0];

  const farmTypeOptions: FarmTypeOption[] = useMemo(() => {
    const data = farmTypesQuery.data;
    if (data?.items?.length) {
      return data.items.map((row) => ({
        value: row.value,
        supportsDailyRecords: row.supports_daily_records,
      }));
    }
    return FALLBACK_FARM_TYPE_OPTIONS;
  }, [farmTypesQuery.data]);

  const effectiveMaxUnits = farmTypesQuery.data?.max_units_per_owner ?? maxUnits;
  const atUnitCap = liveApi && unitTotal >= effectiveMaxUnits;

  useEffect(() => {
    if (farmType || farmTypeOptions.length === 0) return;
    setFarmType(farmTypeOptions[0]?.value ?? "layer");
  }, [farmType, farmTypeOptions]);

  const birdsField = farmType ? birdsPlacedFieldForType(farmType) : birdsPlacedFieldForType("layer");

  const resetFarmForm = useCallback(() => {
    setFarmName("");
    setPlace("");
    setStateName(user?.state ?? "");
    setDistrict(user?.district ?? "");
    setTehsil(user?.tehsil ?? "");
    setPincode(user?.pincode ?? "");
    setAddressLine("");
    setPlace(user?.city ?? "");
    setContactPhone(phone.length >= 10 ? phone.slice(-10) : "");
    setBirdsPlaced("");
    setFarmType(farmTypeOptions[0]?.value ?? "layer");
  }, [farmTypeOptions, phone, user?.city, user?.district, user?.pincode, user?.state, user?.tehsil]);

  const openFarmModal = useCallback(() => {
    resetFarmForm();
    setFarmOpen(true);
  }, [resetFarmForm]);

  const refresh = useCallback(async () => {
    if (!userId || isCustomer) return;
    if (liveApi && !mitraRead) {
      setFarms([]);
      setUnitTotal(0);
      setError(
        t("Farm Mitra needs owner access. Sign in as a poultry owner or ask support to enable mitra permissions."),
      );
      return;
    }
    setLoading(true);
    setError("");
    try {
      if (liveApi) {
        const [loaded, trash] = await Promise.all([
          loadMitraFarmsWithMeta(),
          mitraRead ? listTrashedFarmUnits().catch(() => ({ items: [] as FarmUnitTrashItem[], restore_days: 30 })) : null,
        ]);
        setFarms(loaded.farms);
        setUnitTotal(loaded.total);
        setMaxUnits(loaded.maxUnits);
        setTrashedUnits(trash?.items ?? []);
        setSelectedId((current) => {
          if (current && loaded.farms.some((farm) => farm.id === current)) return current;
          return loaded.farms[0]?.id ?? null;
        });
      } else {
        const next = await loadFarms(userId);
        setFarms(next);
        setSelectedId((current) => {
          if (current && next.some((farm) => farm.id === current)) return current;
          return next[0]?.id ?? null;
        });
      }
    } catch (err) {
      setError(formatMitraUserMessage(err, t));
      setFarms([]);
    } finally {
      setLoading(false);
    }
  }, [userId, isCustomer, liveApi, mitraRead, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const createFarm = async () => {
    if (!userId || !farmName.trim()) return;
    setSaving(true);
    setError("");
    try {
      if (liveApi) {
        if (!mitraWrite) {
          setError(
            t("Your account can view Farm Mitra but cannot add units. Use a poultry owner account to register farms."),
          );
          setSaving(false);
          return;
        }
        if (atUnitCap) {
          setError(
            t("You can register at most 10 farm units. Remove or deactivate one before adding another."),
          );
          setSaving(false);
          return;
        }
        if (!farmType) {
          setError(t("Select a farm or shed type."));
          setSaving(false);
          return;
        }
        if (!contactPhone.trim() || !stateName.trim() || !district.trim()) {
          setError(t("Phone, state, and district are required."));
          setSaving(false);
          return;
        }
        const farm = await createMitraFarmUnit({
          name: farmName.trim(),
          farm_type: farmType,
          place: place.trim(),
          contact_phone: contactPhone.trim(),
          state: stateName.trim(),
          district: district.trim(),
          tehsil: tehsil.trim() || undefined,
          village_city: place.trim() || undefined,
          pincode: pincode.trim() || undefined,
          address_line1: addressLine.trim() || undefined,
          birds_placed: birdsPlaced.trim() ? Number(birdsPlaced) : undefined,
        });
        setFarms((current) => [...current, farm]);
        setUnitTotal((n) => n + 1);
        setSelectedId(farm.id);
      } else {
        const farm: SavedFarm = {
          id: `farm-${Date.now()}`,
          userId,
          name: farmName.trim(),
          place: place.trim(),
          source: "user",
          sheds: [],
        };
        await saveFarm(farm);
        setFarms((current) => [...current, farm]);
        setSelectedId(farm.id);
      }
      setFarmOpen(false);
    } catch (err) {
      setError(formatMitraUserMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  const createShed = async () => {
    if (liveApi) {
      // Backend units are flat — open the create-farm modal instead of nested sheds.
      setShedOpen(false);
      setFarmOpen(true);
      return;
    }
    if (!userId || !selected || !shedName.trim() || !birds.trim()) {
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

  const removeFarmUnit = (farm: SavedFarm) => {
    if (!mitraWrite) return;
    void (async () => {
      const ok = await confirmDestructive({
        title: t("Remove farm unit?"),
        message: t(
          "This hides the unit from your list. Daily records and billing stay stored for 30 days — restore from Recently removed if you change your mind.",
        ),
        confirmLabel: t("Remove"),
        cancelLabel: t("Cancel"),
      });
      if (!ok) return;
      setError("");
      try {
        await deleteFarmUnit(farm.id);
        if (selectedId === farm.id) setSelectedId(null);
        await refresh();
      } catch (err) {
        setError(formatMitraUserMessage(err, t));
      }
    })();
  };

  const restoreFarmUnitById = (unitId: string) => {
    void (async () => {
      setError("");
      try {
        await restoreFarmUnit(unitId);
        await refresh();
      } catch (err) {
        setError(formatMitraUserMessage(err, t));
      }
    })();
  };

  const permanentlyDeleteUnit = (unitId: string, unitName: string) => {
    if (!mitraWrite) return;
    void (async () => {
      const ok = await confirmPermanentDelete({
        title: t("Delete permanently?"),
        message: t(
          `${unitName}: all records and billing for this unit will be erased forever. Restore will no longer be possible.`,
        ),
        confirmLabel: t("Delete forever"),
        cancelLabel: t("Cancel"),
      });
      if (!ok) return;
      setError("");
      try {
        await purgeFarmUnit(unitId);
        await refresh();
      } catch (err) {
        setError(formatMitraUserMessage(err, t));
      }
    })();
  };

  return (
    <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: pageBg }}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 28 }}>
        <View style={{ width: "100%", maxWidth: 1080, alignSelf: "center" }}>
          <ModuleHeader
            title={isCustomer ? "Farm" : "My Farm"}
            subtitle={
              isCustomer
                ? "Farm management tools are available to Poultry Owner accounts."
                : liveApi
                  ? "Remove (30d restore) or delete forever from Recently removed"
                  : "Each farm can hold more than one shed."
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
          ) : liveApi && !mitraRead ? (
            <EmptyState
              description={
                isInternalAccount(user?.backendRole)
                  ? "Farm Mitra is for poultry owner accounts, not staff or admin."
                  : mitraPurchased
                    ? "Sign out and sign in again, or contact support if this continues."
                    : "Farm Mitra requires an active plan. Purchase a plan to add farm units."
              }
              icon="lock-closed-outline"
              title="Farm Mitra access required"
              tone="green"
            />
          ) : (
            <>
              <Text style={{ marginBottom: 12, color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
                {t("Billing Software")}
              </Text>
              <ModuleOption
                background="#EFF6FF"
                color="#1D4ED8"
                icon="receipt-outline"
                disabled={liveApi && !mitraRead}
                onPress={() =>
                  router.push(
                    (selected
                      ? `/(tabs)/(farm)/billing?unitId=${encodeURIComponent(selected.id)}`
                      : "/(tabs)/(farm)/billing") as Href,
                  )
                }
                subtitle={t("Create and share customer invoices")}
                title={t("Billing Software")}
              />

              <View style={{ flexDirection: "row", alignItems: "center", marginTop: 22, marginBottom: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
                    {liveApi ? t("Farm units") : t("Farms")}
                  </Text>
                  {liveApi ? (
                    <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                      {n(unitTotal)} / {n(effectiveMaxUnits)} {t("units registered")}
                    </Text>
                  ) : null}
                </View>
                <Pressable
                  accessibilityLabel={t("Add a farm")}
                  disabled={liveApi && (!mitraWrite || atUnitCap)}
                  onPress={openFarmModal}
                  style={{
                    width: 44,
                    height: 44,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 14,
                    backgroundColor: "#15803D",
                    opacity: liveApi && (!mitraWrite || atUnitCap) ? 0.45 : 1,
                  }}
                >
                  <Ionicons color="#FFFFFF" name="add" size={26} />
                </Pressable>
              </View>

              {loading ? <ActivityIndicator color={colors.ink} style={{ marginVertical: 18 }} /> : null}
              {error ? (
                <Text style={{ marginBottom: 12, color: "#B91C1C", fontFamily: "Poppins_400Regular", fontSize: 13 }}>
                  {error}
                </Text>
              ) : null}

              {!loading && farms.length === 0 ? (
                <EmptyState
                  description={
                    liveApi
                      ? "Add your first farm unit to start daily records and billing."
                      : "Add a farm to begin flock records."
                  }
                  icon="leaf-outline"
                  title="No farms yet"
                  tone="green"
                />
              ) : null}

              <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 }}>
                {farms.map((farm) => {
                  const active = farm.id === selected?.id;
                  const shed = farm.sheds[0];
                  return (
                    <View key={farm.id} style={{ width: columns === 1 ? "100%" : "50%", padding: 6 }}>
                      <View
                        style={{
                          minHeight: 92,
                          flexDirection: "row",
                          alignItems: "center",
                          borderWidth: 2,
                          borderColor: active ? "#15803D" : colors.line,
                          borderRadius: 18,
                          backgroundColor: colors.card,
                          padding: 12,
                        }}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => setSelectedId(farm.id)}
                          style={{ flex: 1, flexDirection: "row", alignItems: "center", minWidth: 0 }}
                        >
                          <PictureSymbol name="barn" size={56} />
                          <View style={{ flex: 1, minWidth: 0, marginLeft: 12 }}>
                            <Text numberOfLines={1} style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 16 }}>
                              {farm.name}
                            </Text>
                            <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 13 }}>
                              {liveApi && shed?.name
                                ? `${t(farmTypeLabelKey(shed.name as FarmUnitType))} · `
                                : ""}
                              {farm.place || t("No place set")}
                              {liveApi
                                ? ` · ${n(shed?.flockBook?.dailyRecords?.length ?? 0)} ${t("days")}`
                                : ` · ${n(farm.sheds.length)} ${t("Sheds")}`}
                            </Text>
                            {liveApi ? (
                              <Text style={{ marginTop: 4, color: "#15803D", fontFamily: "Poppins_500Medium", fontSize: 11 }}>
                                {active ? t("Selected — sheds & remove below") : t("Tap to select this unit")}
                              </Text>
                            ) : null}
                          </View>
                        </Pressable>
                        {liveApi && mitraWrite ? (
                          <Pressable
                            accessibilityLabel={t("Remove farm unit")}
                            onPress={() => removeFarmUnit(farm)}
                            style={{
                              marginLeft: 8,
                              width: 40,
                              height: 40,
                              alignItems: "center",
                              justifyContent: "center",
                              borderRadius: 12,
                              borderWidth: 1,
                              borderColor: "#FECACA",
                              backgroundColor: "#FEF2F2",
                            }}
                          >
                            <Ionicons color="#B91C1C" name="trash-outline" size={20} />
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>

              {selected && farms.length > 0 ? (
                <View style={{ marginTop: 18 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 18 }}>
                        {liveApi ? t("Sheds & record book") : selected.name}
                      </Text>
                      {liveApi ? (
                        <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                          {selected.name}
                        </Text>
                      ) : null}
                    </View>
                    {!liveApi ? (
                      <Pressable
                        accessibilityLabel={t("Add shed")}
                        onPress={() => setShedOpen(true)}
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
                        <Text style={{ marginLeft: 4, color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>
                          {t("Add shed")}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 }}>
                    {selected.sheds.map((shed) => (
                      <View
                        key={shed.id}
                        style={{ width: columns === 3 ? "33.333%" : columns === 2 ? "50%" : "100%", padding: 6 }}
                      >
                        <View
                          style={{
                            borderRadius: 18,
                            backgroundColor: colors.card,
                            borderWidth: 1,
                            borderColor: colors.line,
                            padding: 14,
                          }}
                        >
                          <Pressable
                            onPress={() =>
                              router.push(
                                `/(tabs)/(farm)/shed-book?farmId=${encodeURIComponent(selected.id)}&shedId=${encodeURIComponent(shed.id)}` as Href,
                              )
                            }
                          >
                            <PictureSymbol name="chicken" size={64} />
                            <Text style={{ marginTop: 10, color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 16 }}>
                              {liveApi ? t(farmTypeLabelKey(shed.name as FarmUnitType)) : shed.name}
                            </Text>
                            <Text style={{ marginTop: 4, color: "#15803D", fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>
                              {n(shed.birds)} {t("Live birds")}
                            </Text>
                            <Text style={{ marginTop: 6, color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11 }}>
                              {t("Open record book")} · {n(shed.flockBook?.dailyRecords?.length ?? 0)} {t("days")}
                            </Text>
                          </Pressable>
                          {liveApi && mitraWrite ? (
                            <Pressable
                              onPress={() => removeFarmUnit(selected)}
                              style={{
                                marginTop: 12,
                                minHeight: 42,
                                flexDirection: "row",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: 8,
                                borderRadius: 12,
                                borderWidth: 1,
                                borderColor: "#FECACA",
                                backgroundColor: "#FEF2F2",
                              }}
                            >
                              <Ionicons color="#B91C1C" name="trash-outline" size={18} />
                              <Text style={{ color: "#B91C1C", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                                {t("Remove farm unit")}
                              </Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              {liveApi && trashedUnits.length > 0 ? (
                <View style={{ marginTop: 20, gap: 8 }}>
                  <Text style={{ color: colors.primary, fontFamily: "Poppins_700Bold", fontSize: 16 }}>
                    {t("Recently removed")}
                  </Text>
                  <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                    {t("Restore within 30 days, or delete permanently (two confirmations).")}
                  </Text>
                  {trashedUnits.map((row) => (
                    <View
                      key={row.id}
                      style={{
                        gap: 10,
                        padding: 12,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: colors.line,
                        backgroundColor: colors.cardSoft,
                      }}
                    >
                      <View>
                        <Text style={{ color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>{row.name}</Text>
                        <Text style={{ marginTop: 2, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                          {t(farmTypeLabelKey(row.farm_type))}
                        </Text>
                      </View>
                      {mitraWrite ? (
                        <View style={{ flexDirection: "row", gap: 8, width: "100%" }}>
                          <Pressable
                            accessibilityLabel={t("Restore")}
                            onPress={() => restoreFarmUnitById(row.id)}
                            style={{
                              flex: 1,
                              minHeight: 44,
                              alignItems: "center",
                              justifyContent: "center",
                              borderRadius: 10,
                              backgroundColor: "#15803D",
                            }}
                          >
                            <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 13 }}>{t("Restore")}</Text>
                          </Pressable>
                          <Pressable
                            accessibilityLabel={t("Delete forever")}
                            onPress={() => permanentlyDeleteUnit(row.id, row.name)}
                            style={{
                              flex: 1,
                              minHeight: 44,
                              alignItems: "center",
                              justifyContent: "center",
                              borderRadius: 10,
                              borderWidth: 1,
                              borderColor: "#B91C1C",
                              backgroundColor: "#FEF2F2",
                            }}
                          >
                            <Text style={{ color: "#B91C1C", fontFamily: "Poppins_700Bold", fontSize: 13 }}>{t("Delete forever")}</Text>
                          </Pressable>
                        </View>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}

            </>
          )}
        </View>
      </ScrollView>

      <FormModal
        onClose={() => setFarmOpen(false)}
        size={liveApi ? "large" : "default"}
        title={liveApi ? "Add farm unit" : "Add a farm"}
        visible={farmOpen}
      >
        <View style={{ gap: 10 }}>
          {liveApi ? (
            <Text style={{ color: "#15803D", fontFamily: "Poppins_600SemiBold", fontSize: 11, textTransform: "uppercase" }}>
              {t("Your farm units sync with Farm Mitra on the server.")}
            </Text>
          ) : null}
          {liveApi ? (
            <View style={{ padding: 10, borderRadius: 10, backgroundColor: colors.cardSoft, borderWidth: 1, borderColor: colors.line }}>
              <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 10, textTransform: "uppercase" }}>
                {t("Account email")}
              </Text>
              <Text style={{ marginTop: 4, color: colors.ink, fontFamily: "Poppins_600SemiBold", fontSize: 14 }}>
                {user?.email ?? t("Email not set on your profile")}
              </Text>
            </View>
          ) : null}
          {liveApi ? (
            <>
              <FarmUnitTypeSelect
                disabled={saving}
                onChange={setFarmType}
                options={farmTypeOptions}
                value={farmType}
              />
              <TextInput onChangeText={setFarmName} placeholder={t("Farm name")} placeholderTextColor="#94A3B8" style={fieldStyle} value={farmName} />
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
                pincode={pincode}
                state={stateName}
                tehsil={tehsil}
                onSelect={(item) => {
                  if (item.state) setStateName(item.state);
                  if (item.district) setDistrict(item.district);
                  if (item.tehsil) setTehsil(item.tehsil);
                  if (item.pincode) setPincode(item.pincode);
                  if (item.tehsil && !place.trim()) setPlace(item.tehsil);
                }}
              />
              <TextInput
                onChangeText={setPlace}
                placeholder={t("Village / city")}
                placeholderTextColor="#94A3B8"
                style={fieldStyle}
                value={place}
              />
              <TextInput
                onChangeText={setAddressLine}
                placeholder={t("Landmark / address line (optional)")}
                placeholderTextColor="#94A3B8"
                style={fieldStyle}
                value={addressLine}
              />
              {birdsField.show ? (
                <>
                  <TextInput
                    onChangeText={setBirdsPlaced}
                    keyboardType="number-pad"
                    placeholder={t(birdsField.labelKey)}
                    placeholderTextColor="#94A3B8"
                    style={fieldStyle}
                    value={birdsPlaced}
                  />
                  {birdsField.hintKey ? (
                    <Text style={{ color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                      {t(birdsField.hintKey)}
                    </Text>
                  ) : null}
                </>
              ) : null}
            </>
          ) : (
            <>
              <TextInput onChangeText={setFarmName} placeholder={t("Farm name")} placeholderTextColor="#94A3B8" style={fieldStyle} value={farmName} />
              <TextInput onChangeText={setPlace} placeholder={t("Place")} placeholderTextColor="#94A3B8" style={fieldStyle} value={place} />
            </>
          )}
          {error && farmOpen ? (
            <Text style={{ color: "#B91C1C", fontFamily: "Poppins_400Regular", fontSize: 12 }}>{error}</Text>
          ) : null}
          <Pressable
            onPress={() => void createFarm()}
            disabled={saving || (liveApi && (!mitraWrite || atUnitCap))}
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

      <FormModal onClose={() => setShedOpen(false)} title="Add shed" visible={shedOpen}>
        <View style={{ gap: 10 }}>
          <TextInput onChangeText={setShedName} placeholder={t("Shed name")} placeholderTextColor="#94A3B8" style={fieldStyle} value={shedName} />
          <TextInput keyboardType="number-pad" onChangeText={setBirds} placeholder={t("Number of birds")} placeholderTextColor="#94A3B8" style={fieldStyle} value={birds} />
          <TextInput onChangeText={setAge} placeholder={t("Age")} placeholderTextColor="#94A3B8" style={fieldStyle} value={age} />
          <TextInput onChangeText={setEggs} placeholder={t("Egg count")} placeholderTextColor="#94A3B8" style={fieldStyle} value={eggs} />
          {note ? <Text style={{ color: "#B91C1C", fontFamily: "Poppins_400Regular", fontSize: 12 }}>{t(note)}</Text> : null}
          <Pressable
            onPress={() => void createShed()}
            style={{ minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: "#15803D" }}
          >
            <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_600SemiBold", fontSize: 15 }}>{t("Save shed")}</Text>
          </Pressable>
        </View>
      </FormModal>
    </SafeAreaView>
  );
}
