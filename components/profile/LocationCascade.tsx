import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type LayoutRectangle,
} from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";
import { isMockAuthEnabled } from "../../hooks/useAuth";
import {
  listGeoDistricts,
  listGeoPincodes,
  listGeoStates,
  listGeoTehsils,
  searchPincodes,
  type GeoPincodeItem,
} from "../../services/geoService";
import { useLanguage } from "../../utils/i18n";

type MenuPlacement = LayoutRectangle & {
  openAbove: boolean;
  maxHeight: number;
};

const DEMO_STATES = ["Maharashtra", "Delhi", "Tamil Nadu"];
const DEMO_DISTRICTS: Record<string, string[]> = {
  Maharashtra: ["Pune", "Pune District", "Mumbai"],
  Delhi: ["New Delhi"],
  "Tamil Nadu": ["Chennai"],
};
const DEMO_TEHSILS: Record<string, Record<string, string[]>> = {
  Maharashtra: {
    Pune: ["Pune", "Haveli", "Pimpri-Chinchwad"],
    "Pune District": ["Pune", "Haveli", "Pimpri-Chinchwad"],
    Mumbai: ["Mumbai"],
  },
  Delhi: { "New Delhi": ["Connaught Place"] },
  "Tamil Nadu": { Chennai: ["Chennai"] },
};
const DEMO_PINS: GeoPincodeItem[] = [
  { pincode: "411001", state: "Maharashtra", district: "Pune", tehsil: "Pune", label: "411001 · Pune, Maharashtra" },
  { pincode: "411045", state: "Maharashtra", district: "Pune", tehsil: "Haveli", label: "411045 · Pune, Maharashtra" },
  { pincode: "411062", state: "Maharashtra", district: "Pune District", tehsil: "Pimpri-Chinchwad", label: "411062 · Pimpri-Chinchwad, Maharashtra" },
  { pincode: "400001", state: "Maharashtra", district: "Mumbai", tehsil: "Mumbai", label: "400001 · Mumbai, Maharashtra" },
  { pincode: "110001", state: "Delhi", district: "New Delhi", tehsil: "Connaught Place", label: "110001 · New Delhi, Delhi" },
  { pincode: "600001", state: "Tamil Nadu", district: "Chennai", tehsil: "Chennai", label: "600001 · Chennai, Tamil Nadu" },
];

function filterOptions(options: string[], query: string): string[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return options.slice(0, 120);
  return options.filter((name) => name.toLowerCase().includes(needle)).slice(0, 120);
}

/** Anchor the overlay to the trigger — prefer below; only flip when space is tight. */
function placeMenu(box: LayoutRectangle, preferredMax = 280): MenuPlacement {
  const viewport = Dimensions.get("window");
  const gap = 4;
  const edge = 8;
  const spaceBelow = Math.max(0, viewport.height - (box.y + box.height) - edge);
  const spaceAbove = Math.max(0, box.y - edge);
  // Prefer below like SimpleDropdown. Flip only when below cannot fit a usable list.
  const openAbove = spaceBelow < 160 && spaceAbove > spaceBelow;
  const available = openAbove ? spaceAbove : spaceBelow;
  const maxHeight = Math.max(120, Math.min(preferredMax, available || preferredMax));
  const left = Math.min(Math.max(edge, box.x), Math.max(edge, viewport.width - Math.max(box.width, 220) - edge));
  return { ...box, x: left, openAbove, maxHeight };
}

function menuPanelStyle(box: MenuPlacement, minWidth: number) {
  const top = box.openAbove ? Math.max(8, box.y - box.maxHeight - 4) : box.y + box.height + 4;
  return {
    position: "absolute" as const,
    top,
    left: box.x,
    width: Math.max(box.width, minWidth),
    maxHeight: box.maxHeight,
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden" as const,
    elevation: 12,
    shadowColor: "#0F172A",
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  };
}

function measureTrigger(
  ref: RefObject<View | null>,
  onMeasured: (box: LayoutRectangle) => void,
) {
  const node = ref.current;
  if (!node) return;

  const apply = (x: number, y: number, width: number, height: number) => {
    if (width <= 0 || height <= 0) return;
    onMeasured({ x, y, width, height });
  };

  // Web: getBoundingClientRect is viewport-accurate for Modal overlays.
  if (Platform.OS === "web") {
    requestAnimationFrame(() => {
      const el = node as unknown as { getBoundingClientRect?: () => DOMRect };
      const rect = typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect() : null;
      if (rect && rect.width > 0) {
        apply(rect.left, rect.top, rect.width, rect.height);
        return;
      }
      node.measureInWindow(apply);
    });
    return;
  }

  requestAnimationFrame(() => {
    node.measureInWindow(apply);
  });
}

/** Searchable overlay select — never expands inline (avoids modal/scroll clipping). */
function SearchSelect({
  label,
  value,
  placeholder,
  options,
  loading,
  disabled,
  emptyHint,
  onPick,
  requestOpen = 0,
}: {
  label: string;
  value: string;
  placeholder: string;
  options: string[];
  loading?: boolean;
  disabled?: boolean;
  emptyHint?: string;
  onPick: (name: string) => void;
  requestOpen?: number;
}) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const triggerRef = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const [menuBox, setMenuBox] = useState<MenuPlacement | null>(null);
  const [query, setQuery] = useState("");
  const seenOpen = useRef(0);

  const openMenu = () => {
    if (disabled) return;
    measureTrigger(triggerRef, (box) => {
      setMenuBox(placeMenu(box));
      setQuery("");
      setOpen(true);
    });
  };

  const closeMenu = () => {
    setOpen(false);
    setMenuBox(null);
    setQuery("");
  };

  useEffect(() => {
    if (!requestOpen || requestOpen === seenOpen.current || disabled) return;
    if (loading) return;
    if (options.length === 0) return;
    seenOpen.current = requestOpen;
    openMenu();
  }, [requestOpen, disabled, loading, options.length]);

  const filtered = useMemo(() => filterOptions(options, query), [options, query]);
  const listMax = menuBox ? Math.max(80, menuBox.maxHeight - 48) : 220;

  return (
    <View style={{ flex: 1, minWidth: "48%" }}>
      <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11, textTransform: "uppercase" }}>
        {label}
      </Text>
      <View ref={triggerRef} collapsable={false} style={{ marginTop: 6 }}>
        <Pressable
          accessibilityLabel={label}
          accessibilityRole="button"
          accessibilityState={{ expanded: open, disabled: Boolean(disabled) }}
          disabled={disabled}
          onPress={() => {
            if (open) closeMenu();
            else openMenu();
          }}
          style={{
            minHeight: 44,
            borderWidth: 1,
            borderColor: open ? "#86EFAC" : colors.line,
            borderRadius: 10,
            paddingHorizontal: 12,
            paddingVertical: 10,
            backgroundColor: disabled ? colors.cardSoft : colors.card,
            flexDirection: "row",
            alignItems: "center",
            opacity: disabled ? 0.65 : 1,
          }}
        >
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              color: value ? colors.ink : colors.muted,
              fontFamily: "Poppins_500Medium",
              fontSize: 14,
            }}
          >
            {value || placeholder}
          </Text>
          {loading ? (
            <ActivityIndicator color={colors.ink} size="small" />
          ) : (
            <Ionicons color={colors.muted} name={open ? "chevron-up" : "chevron-down"} size={16} />
          )}
        </Pressable>
      </View>

      <Modal transparent visible={open} animationType="fade" onRequestClose={closeMenu}>
        <View style={{ flex: 1 }}>
          <Pressable
            accessibilityLabel={t("Close")}
            accessibilityRole="button"
            onPress={closeMenu}
            style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
          />
          {menuBox ? (
            <View
              style={[
                menuPanelStyle(menuBox, 220),
                { borderColor: colors.line, backgroundColor: colors.card },
              ]}
            >
              <TextInput
                autoFocus
                onChangeText={setQuery}
                placeholder={placeholder}
                placeholderTextColor={colors.muted}
                style={{
                  borderBottomWidth: 1,
                  borderBottomColor: colors.line,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  color: colors.ink,
                  fontFamily: "Poppins_500Medium",
                  fontSize: 13,
                }}
                value={query}
              />
              <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled style={{ maxHeight: listMax }}>
                {loading && filtered.length === 0 ? (
                  <View style={{ padding: 14, alignItems: "center" }}>
                    <ActivityIndicator color={colors.ink} />
                    <Text style={{ marginTop: 8, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                      {t("Loading locations…")}
                    </Text>
                  </View>
                ) : filtered.length > 0 ? (
                  filtered.map((name) => {
                    const active = name === value;
                    return (
                      <Pressable
                        key={name}
                        accessibilityRole="button"
                        onPress={() => {
                          onPick(name);
                          closeMenu();
                        }}
                        style={{
                          minHeight: 42,
                          paddingHorizontal: 12,
                          justifyContent: "center",
                          backgroundColor: active ? "#EFF6FF" : colors.card,
                          borderBottomWidth: 1,
                          borderBottomColor: colors.line,
                        }}
                      >
                        <Text
                          style={{
                            color: active ? "#1D4ED8" : colors.ink,
                            fontFamily: active ? "Poppins_600SemiBold" : "Poppins_500Medium",
                            fontSize: 13,
                          }}
                        >
                          {name}
                        </Text>
                      </Pressable>
                    );
                  })
                ) : (
                  <Text style={{ padding: 12, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                    {emptyHint || t("No options found")}
                  </Text>
                )}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

/** Pincode field with cascade list + remote search, overlay only. */
function PincodeSearchSelect({
  value,
  cascadePins,
  loadingCascade,
  disabled,
  onPick,
  requestOpen = 0,
}: {
  value: string;
  cascadePins: GeoPincodeItem[];
  loadingCascade?: boolean;
  disabled?: boolean;
  onPick: (item: GeoPincodeItem) => void;
  requestOpen?: number;
}) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const triggerRef = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const [menuBox, setMenuBox] = useState<MenuPlacement | null>(null);
  const [query, setQuery] = useState("");
  const [remoteHits, setRemoteHits] = useState<GeoPincodeItem[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const seenOpen = useRef(0);

  const openMenu = (seedQuery = "") => {
    if (disabled) return;
    measureTrigger(triggerRef, (box) => {
      setMenuBox(placeMenu(box, 300));
      setQuery(seedQuery);
      setOpen(true);
    });
  };

  const closeMenu = () => {
    setOpen(false);
    setMenuBox(null);
    setQuery("");
    setRemoteHits([]);
  };

  useEffect(() => {
    if (!requestOpen || requestOpen === seenOpen.current || disabled) return;
    if (loadingCascade) return;
    if (cascadePins.length === 0) return;
    seenOpen.current = requestOpen;
    openMenu("");
  }, [requestOpen, disabled, loadingCascade, cascadePins.length]);

  useEffect(() => {
    if (!open || disabled) return;
    const q = query.trim();
    const digits = q.replace(/\D/g, "");
    const useDigits = digits.length >= 3;
    const usePlace = !useDigits && /[A-Za-z]/.test(q) && q.length >= 2;
    if (!useDigits && !usePlace) {
      setRemoteHits([]);
      return;
    }
    if (/^[1-9][0-9]{5}$/.test(q) && q === value) {
      setRemoteHits([]);
      return;
    }
    const timer = setTimeout(() => {
      void (async () => {
        setLoadingRemote(true);
        try {
          if (isMockAuthEnabled) {
            const needle = q.toLowerCase();
            setRemoteHits(
              DEMO_PINS.filter(
                (row) =>
                  row.pincode.startsWith(digits || "x") ||
                  row.district.toLowerCase().includes(needle) ||
                  row.state.toLowerCase().includes(needle) ||
                  (row.tehsil ?? "").toLowerCase().includes(needle),
              ),
            );
          } else {
            const res = await searchPincodes(useDigits ? digits : q);
            setRemoteHits(res.items);
          }
        } catch {
          setRemoteHits([]);
        } finally {
          setLoadingRemote(false);
        }
      })();
    }, 280);
    return () => clearTimeout(timer);
  }, [query, disabled, value, open]);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const fromCascade = cascadePins.filter((row) => {
      if (!q) return true;
      return (
        row.pincode.includes(q.replace(/\D/g, "") || q) ||
        row.label.toLowerCase().includes(q) ||
        (row.tehsil ?? "").toLowerCase().includes(q)
      );
    });
    const byPin = new Map<string, GeoPincodeItem>();
    for (const row of [...fromCascade, ...remoteHits]) byPin.set(row.pincode, row);
    return Array.from(byPin.values()).slice(0, 40);
  }, [cascadePins, remoteHits, query]);

  const loading = loadingCascade || loadingRemote;
  const listMax = menuBox ? Math.max(80, menuBox.maxHeight - 48) : 220;

  return (
    <View style={{ flex: 1, minWidth: "48%" }}>
      <Text style={{ color: colors.muted, fontFamily: "Poppins_500Medium", fontSize: 11, textTransform: "uppercase" }}>
        {t("Pincode")}
      </Text>
      <View ref={triggerRef} collapsable={false} style={{ marginTop: 6 }}>
        <Pressable
          accessibilityLabel={t("Pincode")}
          accessibilityRole="button"
          accessibilityState={{ expanded: open, disabled: Boolean(disabled) }}
          disabled={disabled}
          onPress={() => {
            if (open) closeMenu();
            else openMenu("");
          }}
          style={{
            minHeight: 44,
            borderWidth: 1,
            borderColor: open ? "#86EFAC" : colors.line,
            borderRadius: 10,
            paddingHorizontal: 12,
            paddingVertical: 10,
            backgroundColor: disabled ? colors.cardSoft : colors.card,
            flexDirection: "row",
            alignItems: "center",
            opacity: disabled ? 0.65 : 1,
          }}
        >
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              color: value ? colors.ink : colors.muted,
              fontFamily: "Poppins_500Medium",
              fontSize: 14,
            }}
          >
            {value || t("Type pincode or city")}
          </Text>
          {loadingCascade ? (
            <ActivityIndicator color={colors.ink} size="small" />
          ) : (
            <Ionicons color={colors.muted} name={open ? "chevron-up" : "chevron-down"} size={16} />
          )}
        </Pressable>
      </View>

      <Modal transparent visible={open} animationType="fade" onRequestClose={closeMenu}>
        <View style={{ flex: 1 }}>
          <Pressable
            accessibilityLabel={t("Close")}
            accessibilityRole="button"
            onPress={closeMenu}
            style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
          />
          {menuBox ? (
            <View
              style={[
                menuPanelStyle(menuBox, 260),
                { borderColor: colors.line, backgroundColor: colors.card },
              ]}
            >
              <TextInput
                autoFocus
                onChangeText={setQuery}
                placeholder={t("Type pincode or city name")}
                placeholderTextColor={colors.muted}
                style={{
                  borderBottomWidth: 1,
                  borderBottomColor: colors.line,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  color: colors.ink,
                  fontFamily: "Poppins_500Medium",
                  fontSize: 13,
                }}
                value={query}
              />
              <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled style={{ maxHeight: listMax }}>
                {loading && suggestions.length === 0 ? (
                  <View style={{ padding: 14, alignItems: "center" }}>
                    <ActivityIndicator color={colors.ink} />
                    <Text style={{ marginTop: 8, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                      {t("Loading locations…")}
                    </Text>
                  </View>
                ) : suggestions.length > 0 ? (
                  suggestions.map((item) => {
                    const active = item.pincode === value;
                    return (
                      <Pressable
                        key={`${item.pincode}-${item.label}`}
                        accessibilityRole="button"
                        onPress={() => {
                          onPick(item);
                          closeMenu();
                        }}
                        style={{
                          minHeight: 44,
                          paddingHorizontal: 12,
                          justifyContent: "center",
                          backgroundColor: active ? "#EFF6FF" : colors.card,
                          borderBottomWidth: 1,
                          borderBottomColor: colors.line,
                        }}
                      >
                        <Text
                          style={{
                            color: active ? "#1D4ED8" : colors.ink,
                            fontFamily: active ? "Poppins_600SemiBold" : "Poppins_500Medium",
                            fontSize: 13,
                          }}
                        >
                          {item.label}
                        </Text>
                      </Pressable>
                    );
                  })
                ) : (
                  <Text style={{ padding: 12, color: colors.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                    {t("Type a pincode or city name")}
                  </Text>
                )}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

export function LocationCascade({
  pincode,
  district,
  state,
  tehsil: tehsilProp,
  editable,
  onSelect,
}: {
  pincode: string;
  district: string;
  state: string;
  tehsil?: string;
  editable: boolean;
  onSelect: (item: GeoPincodeItem) => void;
  /** @deprecated unused — kept for call-site compatibility */
  showQuickPincodeSearch?: boolean;
}) {
  const { t } = useLanguage();
  const [states, setStates] = useState<string[]>([]);
  const [districts, setDistricts] = useState<string[]>([]);
  const [tehsils, setTehsils] = useState<string[]>([]);
  const [tehsil, setTehsil] = useState(tehsilProp ?? "");
  const [pins, setPins] = useState<GeoPincodeItem[]>([]);
  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [loadingTehsils, setLoadingTehsils] = useState(false);
  const [loadingPins, setLoadingPins] = useState(false);
  const [loadNote, setLoadNote] = useState("");
  const [openDistrict, setOpenDistrict] = useState(0);
  const [openTehsil, setOpenTehsil] = useState(0);
  const [openPin, setOpenPin] = useState(0);

  useEffect(() => {
    setTehsil(tehsilProp ?? "");
  }, [tehsilProp]);

  useEffect(() => {
    if (!editable) return;
    let cancelled = false;
    setLoadingStates(true);
    setLoadNote("");
    void (async () => {
      try {
        if (isMockAuthEnabled) {
          if (!cancelled) setStates(DEMO_STATES);
          return;
        }
        const res = await listGeoStates();
        const names = res.items.map((item) => item.name).filter(Boolean);
        if (cancelled) return;
        if (names.length) setStates(names);
        else {
          setStates(DEMO_STATES);
          setLoadNote(t("Location list empty — showing sample states."));
        }
      } catch {
        if (cancelled) return;
        setStates(DEMO_STATES);
        setLoadNote(t("Could not load states from server — showing sample list."));
      } finally {
        if (!cancelled) setLoadingStates(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editable, t]);

  useEffect(() => {
    if (!editable || !state) {
      setDistricts([]);
      return;
    }
    let cancelled = false;
    setLoadingDistricts(true);
    void (async () => {
      try {
        if (isMockAuthEnabled) {
          if (!cancelled) setDistricts(DEMO_DISTRICTS[state] ?? []);
          return;
        }
        const res = await listGeoDistricts(state);
        const names = res.items.map((item) => item.name).filter(Boolean);
        if (!cancelled) setDistricts(names.length ? names : DEMO_DISTRICTS[state] ?? []);
      } catch {
        if (!cancelled) setDistricts(DEMO_DISTRICTS[state] ?? []);
      } finally {
        if (!cancelled) setLoadingDistricts(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editable, state]);

  useEffect(() => {
    if (!editable || !state || !district) {
      setTehsils([]);
      return;
    }
    let cancelled = false;
    setLoadingTehsils(true);
    void (async () => {
      try {
        if (isMockAuthEnabled) {
          if (!cancelled) setTehsils(DEMO_TEHSILS[state]?.[district] ?? []);
          return;
        }
        const tehsilRes = await listGeoTehsils(state, district);
        const names = tehsilRes.items.map((item) => item.name).filter(Boolean);
        if (!cancelled) setTehsils(names.length ? names : DEMO_TEHSILS[state]?.[district] ?? []);
      } catch {
        if (!cancelled) setTehsils(DEMO_TEHSILS[state]?.[district] ?? []);
      } finally {
        if (!cancelled) setLoadingTehsils(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editable, state, district]);

  useEffect(() => {
    if (!editable || !state || !district) {
      setPins([]);
      return;
    }
    let cancelled = false;
    setLoadingPins(true);
    void (async () => {
      try {
        if (isMockAuthEnabled) {
          if (!cancelled) {
            setPins(
              DEMO_PINS.filter(
                (row) =>
                  row.state === state &&
                  row.district === district &&
                  (!tehsil || row.tehsil === tehsil),
              ),
            );
          }
          return;
        }
        const pinRes = await listGeoPincodes(state, district, 80, tehsil || undefined);
        if (cancelled) return;
        setPins(
          pinRes.items.length
            ? pinRes.items
            : DEMO_PINS.filter(
                (row) =>
                  row.state === state &&
                  row.district === district &&
                  (!tehsil || row.tehsil === tehsil),
              ),
        );
      } catch {
        if (!cancelled) {
          setPins(
            DEMO_PINS.filter(
              (row) =>
                row.state === state &&
                row.district === district &&
                (!tehsil || row.tehsil === tehsil),
            ),
          );
        }
      } finally {
        if (!cancelled) setLoadingPins(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editable, state, district, tehsil]);

  const pickState = (name: string) => {
    if (name === state) return;
    setTehsil("");
    setOpenDistrict((n) => n + 1);
    onSelect({ pincode: "", state: name, district: "", tehsil: null, label: name });
  };

  const pickDistrict = (name: string) => {
    setTehsil("");
    setOpenTehsil((n) => n + 1);
    onSelect({ pincode: "", state, district: name, tehsil: null, label: `${name}, ${state}` });
  };

  return (
    <View style={{ width: "100%", gap: 10 }}>
      {loadNote ? (
        <Text style={{ color: "#92400E", fontFamily: "Poppins_400Regular", fontSize: 11, lineHeight: 16 }}>{loadNote}</Text>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <SearchSelect
          disabled={!editable}
          emptyHint={t("No states available")}
          label={t("State")}
          loading={loadingStates}
          onPick={pickState}
          options={states}
          placeholder={t("Type to search state")}
          value={state}
        />
        <SearchSelect
          disabled={!editable || !state}
          emptyHint={state ? t("No districts for this state") : t("Select a state first")}
          label={t("District")}
          loading={loadingDistricts}
          onPick={pickDistrict}
          options={districts}
          placeholder={t("Type to search district")}
          requestOpen={openDistrict}
          value={district}
        />
        <SearchSelect
          disabled={!editable || !district}
          emptyHint={district ? t("No tehsils for this district") : t("Select a district first")}
          label={t("Tehsil / city")}
          loading={loadingTehsils}
          onPick={(name) => {
            setTehsil(name);
            setOpenPin((n) => n + 1);
            onSelect({ pincode: "", state, district, tehsil: name, label: `${name}, ${district}` });
          }}
          options={tehsils}
          placeholder={t("Type to search tehsil")}
          requestOpen={openTehsil}
          value={tehsil}
        />
        <PincodeSearchSelect
          cascadePins={pins}
          disabled={!editable}
          loadingCascade={loadingPins}
          onPick={(item) => {
            if (item.tehsil) setTehsil(item.tehsil);
            onSelect(item);
          }}
          requestOpen={openPin}
          value={pincode}
        />
      </View>
    </View>
  );
}
