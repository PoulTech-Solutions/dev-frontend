import { Ionicons } from "@expo/vector-icons";
import { ImageBackground } from "expo-image";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AdminDashboard } from "../../components/admin/AdminDashboard";
import { OwnerMitraDashboardPanel } from "../../components/mitra/OwnerMitraDashboardPanel";
import { ApiConfigBanner } from "../../components/market/ApiConfigBanner";
import { MarketHubNote } from "../../components/market/MarketHubPicker";
import { RateDetailModal, type RateCardId } from "../../components/market/RateDetailModal";
import { PictureSymbol, type PictureName } from "../../components/ui/PictureSymbol";
import { RateTicker } from "../../components/ui/RateTicker";
import { MainCard } from "../../components/ui/MainCard";
import { pageToneColor, SectionTitle, type CardTone } from "../../components/ui/SectionTitle";
import { useAppLayout } from "../../hooks/useAppLayout";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useMarketDashboard } from "../../hooks/useMarketDashboard";
import { useMarketDemoMode } from "../../hooks/useMarketDemoMode";
import { useMitraDashboard } from "../../hooks/useMitra";
import {
  loadFarms,
  subscribeFarmsChanged,
  summarizeFarmPortfolio,
  type FarmPortfolioSummary,
  type SavedFarm,
} from "../../services/localRecords";
import { loadMitraFarms } from "../../services/mitraFarmAdapter";
import { latestFlockSize } from "../../utils/farmRecordCalc";
import {
  rateDelta,
  useAdminDemoStore,
  type AdminDemoRate,
  type RateWindow,
} from "../../store/useAdminDemoStore";
import { useAuthStore } from "../../store/useAuthStore";
import { useRawMaterialRateStore } from "../../store/useRawMaterialRateStore";
import { DEMO_PRODUCTS } from "../../utils/demoData";
import { firstName } from "../../utils/displayName";
import { RAW_MATERIAL_GROUPS } from "../../utils/rawMaterials";
import { useLanguage } from "../../utils/i18n";
import { StatusBanner } from "../../components/ui/StatusBanner";
import { formatApiUserMessage, getApiErrorCode } from "../../utils/apiErrors";
import {
  hasDynamicMarketValue,
  isLiveMarketRateId,
  MARKET_RATE_LAYOUT,
  mergeLiveMarketRates,
  parseMarketAmount,
  resolveTickerDisplayValue,
} from "../../utils/marketRates";

type RateDetail = { id: RateCardId; window: RateWindow };

const FARM_POINTS = [
  "Keep your poultry on your finger",
  "Handle your farm in an organised and simple way",
  "Now it is time to relax and enjoy your farming unit",
] as const;

const RATE_CARDS: {
  id: RateCardId;
  title: string;
  icon: PictureName;
  color: string;
  background: string;
}[] = [
  { id: "eggs", title: "Egg rate", icon: "egg", color: "#B45309", background: "#FEF3C7" },
  { id: "culls", title: "Culls rate", icon: "bird", color: "#C2410C", background: "#FFEDD5" },
  { id: "broilers", title: "Broiler rate", icon: "chicken", color: "#15803D", background: "#DCFCE7" },
];

const SERVICES: { title: string; icon: PictureName }[] = [
  { title: "Vaccination team", icon: "syringe" },
  { title: "Medicine door delivery", icon: "pill" },
  { title: "Water quality testing", icon: "water" },
  { title: "Feed quality testing", icon: "wheat" },
  { title: "Flock health checkup", icon: "stethoscope" },
];

const MATERIAL_PICTURE: Record<string, PictureName> = {
  maize: "corn",
  bajara: "grain",
  jowari: "wheat",
  wheat: "wheat",
  "broken-rice": "rice",
  "rice-polish": "rice",
  dorb: "sack",
  "soya-doc": "seed",
  "full-fat-soya": "seed",
  "rapeseed-doc": "sprout",
  "mustard-doc": "flower",
  gne: "peanut",
  ddgs: "grain",
  "sunflower-doc": "flower",
  gnc: "peanut",
  "cotton-seed-meal": "sack",
  "fish-meal": "sack",
  mgm: "grain",
  rgm: "rice",
  "guar-korma": "seed",
  "soya-hi-pro": "seed",
  mbm: "sack",
};

const UP = "#15803D";
const DOWN = "#B91C1C";

function money(value: number) {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function quoteColor(value: number, previous: number, ink: string) {
  if (value > previous) return UP;
  if (value < previous) return DOWN;
  return ink;
}

/** Title + subtitle + content share one outer card. */
function SectionCard({
  title,
  subtitle,
  tone = "green",
  children,
}: {
  title: string;
  subtitle?: string;
  tone?: CardTone;
  children: ReactNode;
}) {
  return (
    <MainCard tone={tone}>
      <SectionTitle subtitle={subtitle} title={title} tone={tone} />
      {children}
    </MainCard>
  );
}

export default function DashboardScreen() {
  const router = useRouter();
  const { t, n } = useLanguage();
  const { width, sidebarVisible } = useAppLayout();
  const { colors: theme, isDark } = useAppTheme();
  const pageBg = pageToneColor("green", isDark, theme.page);
  const user = useAuthStore((state) => state.user);
  const demoRates = useAdminDemoStore((state) => state.rates);
  const rawMaterials = useRawMaterialRateStore((state) => state.items);
  const demoMode = useMarketDemoMode();
  const marketQuery = useMarketDashboard(null, true, { refetchInterval: 5 * 60_000 });
  const isPoultryOwner = user?.role === "poultry_owner";
  const mitraDashboardQuery = useMitraDashboard(isPoultryOwner && !demoMode, { recent_limit: 3 });
  const [rateDetail, setRateDetail] = useState<RateDetail | null>(null);
  const [farms, setFarms] = useState<SavedFarm[]>([]);
  const [farmSummary, setFarmSummary] = useState<FarmPortfolioSummary | null>(null);
  const pagePadding = width < 480 ? 12 : 18;
  const rateColumns = width >= 980 ? 3 : 1;
  const materialsBeside = width >= 860;
  /** Energy + Protein side by side; Fiber sits under (short list). */
  const materialPairBeside = width >= 520;
  const contentWidth = Math.min(Math.max(0, width - pagePadding * 2), 1180);
  const helloName = firstName(user?.name) || t("farmer");

  useFocusEffect(
    useCallback(() => {
      if (!demoMode) {
        void marketQuery.refetch();
        if (user?.role === "poultry_owner") void mitraDashboardQuery.refetch();
      }
      void useRawMaterialRateStore.getState().load().catch(() => undefined);
      if (!user?.id || user.role === "admin") return;
      let active = true;
      const refresh = () => {
        if (!demoMode) {
          void loadMitraFarms()
            .then((next) => {
              if (!active) return;
              setFarms(next);
              setFarmSummary(summarizeFarmPortfolio(next));
            })
            .catch(() => {
              if (!active) return;
              setFarms([]);
              setFarmSummary(null);
            });
          return;
        }
        void loadFarms(user.id)
          .then((next) => {
            if (!active) return;
            setFarms(next);
            setFarmSummary(summarizeFarmPortfolio(next));
          })
          .catch(() => {
            if (!active) return;
            setFarms([]);
            setFarmSummary(null);
          });
      };
      refresh();
      const unsubscribe = demoMode ? subscribeFarmsChanged(refresh) : () => undefined;
      return () => {
        active = false;
        unsubscribe();
      };
    }, [user?.id, user?.role, demoMode, marketQuery.refetch, mitraDashboardQuery.refetch]),
  );

  const marketErrorCode = getApiErrorCode(marketQuery.error);
  const needsMarketLocation = !demoMode && marketErrorCode === "profile_location_required";
  const hasProfileLocation = Boolean(user?.pincode?.trim());
  const marketLoading = !demoMode && marketQuery.isLoading;
  const marketSyncMissing = !demoMode && marketErrorCode === "market_data_unavailable";

  const rates = useMemo((): AdminDemoRate[] => {
    const layout = demoMode ? demoRates : MARKET_RATE_LAYOUT;
    return mergeLiveMarketRates(layout, marketQuery.data, demoMode);
  }, [demoRates, demoMode, marketQuery.data]);

  const liveZone =
    marketQuery.data?.metadata?.resolved_zone ?? marketQuery.data?.metadata?.selected_zone ?? null;

  const tickerItems = useMemo(() => {
    if (!demoMode) {
      const rateByTitleHint: Record<string, string> = {
        "Egg rate": "eggs",
        Eggs: "eggs",
        "Culls rate": "culls",
        "Culls birds": "culls",
        "Broiler rate": "broilers",
        Broilers: "broilers",
      };
      const fromApi =
        marketQuery.data?.ticker
          ?.map((item) => {
            const rateId = rateByTitleHint[item.label];
            const rate = rateId ? rates.find((row) => row.id === rateId) : undefined;
            const display = resolveTickerDisplayValue(item.value, rate);
            if (display === null) return null;
            const today = Number(display);
            const yesterday = parseMarketAmount(rate?.previousValue);
            return {
              label: item.label,
              value: money(today),
              change:
                Number.isFinite(today) && yesterday !== null
                  ? Math.round((today - yesterday) * 10) / 10
                  : item.change ?? 0,
            };
          })
          .filter((item): item is { label: string; value: string; change: number } => item !== null) ?? [];
      if (fromApi.length) return fromApi;

      return RATE_CARDS.filter((card) => card.id === "eggs" || card.id === "culls" || card.id === "broilers")
        .map((card) => {
          const rate = rates.find((item) => item.id === card.id);
          const today = parseMarketAmount(rate?.value);
          const yesterday = parseMarketAmount(rate?.previousValue);
          if (today === null) return null;
          return {
            label: card.title,
            value: money(today),
            change:
              today !== null && yesterday !== null ? Math.round((today - yesterday) * 10) / 10 : 0,
          };
        })
        .filter((item): item is { label: string; value: string; change: number } => item !== null);
    }

    return [
      ...RATE_CARDS.map((card) => {
        const rate = rates.find((item) => item.id === card.id);
        const today = parseMarketAmount(rate?.value) ?? 0;
        const yesterday = parseMarketAmount(rate?.previousValue);
        return {
          label: card.title,
          value: money(Number.isFinite(today) ? today : 0),
          change:
            Number.isFinite(today) && yesterday !== null && Number.isFinite(yesterday)
              ? Math.round((today - yesterday) * 10) / 10
              : 0,
        };
      }),
      ...rawMaterials.map((item) => ({
        label: item.name,
        value: money(item.price),
        change: 0,
      })),
    ];
  }, [demoMode, marketQuery.data?.ticker, rates, rawMaterials]);

  // Hooks must run unconditionally — early return only after all hooks above.
  if (user?.role === "admin") {
    return <AdminDashboard demoMode={demoMode} />;
  }

  const open = (href: Href) => router.push(href);
  const detailCard = rateDetail ? RATE_CARDS.find((card) => card.id === rateDetail.id) : undefined;
  const detailRate = rateDetail ? rates.find((item) => item.id === rateDetail.id) : undefined;
  const previewProducts = DEMO_PRODUCTS.slice(0, 4);

  const servicesGrid = (
    <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5 }}>
      {SERVICES.map((service) => (
        <View key={service.title} style={{ width: "50%", padding: 5 }}>
          <Pressable
            accessibilityLabel={t(service.title)}
            accessibilityRole="button"
            className="cursor-pointer"
            onPress={() => open("/(tabs)/(services)/booking")}
            style={{
              minHeight: 132,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: theme.line,
              backgroundColor: theme.cardSoft,
              padding: 12,
            }}
          >
            <PictureSymbol name={service.icon} size={44} />
            <Text
              style={{
                marginTop: 10,
                color: theme.ink,
                fontFamily: "Poppins_700Bold",
                fontSize: 13,
                lineHeight: 18,
                textTransform: "uppercase",
              }}
            >
              {t(service.title)}
            </Text>
            <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center" }}>
              <Text style={{ color: "#15803D", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>{t("Book now")}</Text>
              <Ionicons color="#15803D" name="chevron-forward" size={14} style={{ marginLeft: 2 }} />
            </View>
          </Pressable>
        </View>
      ))}
    </View>
  );

  return (
    <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: pageBg }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: pagePadding,
          paddingTop: sidebarVisible ? 18 : 10,
          paddingBottom: 28,
        }}
        refreshControl={
          <RefreshControl
            refreshing={Boolean(
              (marketQuery.isFetching && !marketQuery.isLoading) ||
                (isPoultryOwner && !demoMode && mitraDashboardQuery.isFetching && !mitraDashboardQuery.isLoading),
            )}
            onRefresh={() => {
              void (async () => {
                const { ensureFreshAccessToken } = await import("../../services/api");
                await ensureFreshAccessToken();
                await marketQuery.refetch();
                if (isPoultryOwner && !demoMode) await mitraDashboardQuery.refetch();
              })();
            }}
          />
        }
      >
        <View style={{ width: "100%", maxWidth: contentWidth, alignSelf: "center", gap: 22 }}>
          <MainCard padded={false} tone="plain">
            <Pressable
              accessibilityLabel={t("Open My Farm")}
              accessibilityRole="button"
              className="cursor-pointer"
              onPress={() => open("/(tabs)/(farm)/records")}
            >
              <ImageBackground
                contentFit="cover"
                source={require("../../assets/images/login-hero.jpg")}
                style={{ width: "100%", minHeight: 220 }}
              >
                <View style={{ flex: 1, backgroundColor: "rgba(15, 46, 24, 0.72)", padding: 20 }}>
                  <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 26 }}>
                    {t("Hello, {name}").replace("{name}", helloName)}
                  </Text>
                  <View style={{ marginTop: 16, gap: 8 }}>
                    {FARM_POINTS.map((point) => (
                      <Text key={point} style={{ color: "#F0FDF4", fontFamily: "Poppins_500Medium", fontSize: 15, lineHeight: 22 }}>
                        {t(point)}
                      </Text>
                    ))}
                  </View>
                </View>
              </ImageBackground>
            </Pressable>
          </MainCard>

          <SectionCard
            title="Poultry info and updates"
            subtitle={demoMode ? "Today's egg, culls, broiler and feed rates" : undefined}
            tone="amber"
          >
            <ApiConfigBanner />
            {demoMode ? (
              <Text style={{ marginBottom: 12, color: theme.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                {t("Demo mode — sample rates. Use real login with pincode for live NECC data.")}
              </Text>
            ) : null}
            {!demoMode ? (
              <MarketHubNote hasProfileLocation={hasProfileLocation} selectedZone={liveZone} />
            ) : null}
            {marketSyncMissing ? (
              <StatusBanner
                message={formatApiUserMessage(marketQuery.error, t, {
                  fallback: t("Egg rates are not synced yet. Try again later."),
                })}
                style={{ marginBottom: 12 }}
                variant="info"
              />
            ) : null}
            {!demoMode && marketQuery.error && !marketSyncMissing && !needsMarketLocation ? (
              <StatusBanner
                message={formatApiUserMessage(marketQuery.error, t, {
                  fallback: t("Could not load live rates."),
                })}
                style={{ marginBottom: 12 }}
                variant="error"
              />
            ) : null}
            {marketLoading ? (
              <Text style={{ marginBottom: 12, color: theme.muted, fontFamily: "Poppins_400Regular", fontSize: 13 }}>
                {t("Loading live egg rates…")}
              </Text>
            ) : null}
            {!demoMode && marketQuery.data?.metadata.price_as_of && marketQuery.data.metadata.is_live_today === false ? (
              <Text style={{ marginBottom: 12, color: theme.muted, fontFamily: "Poppins_400Regular", fontSize: 12 }}>
                {t("Egg rate as of NECC sheet:")}{" "}
                <Text style={{ fontFamily: "Poppins_600SemiBold", color: theme.ink }}>
                  {marketQuery.data.metadata.price_as_of}
                </Text>
              </Text>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 }}>
              {RATE_CARDS.map((card) => {
                const rate = rates.find((item) => item.id === card.id);
                const yesterday = parseMarketAmount(rate?.previousValue);
                const today = parseMarketAmount(rate?.value);
                const tomorrow = parseMarketAmount(rate?.nextValue);
                const monthDelta = rate ? rateDelta(rate.month) : 0;
                const yearDelta = rate ? rateDelta(rate.year) : 0;
                const isLiveRate = isLiveMarketRateId(card.id, demoMode, marketQuery.data);
                const hasMergedPrice = hasDynamicMarketValue(rate);
                const isPoultryCard = card.id === "culls" || card.id === "broilers";
                const isCalendarRateCard = card.id === "eggs" || isPoultryCard;
                const rateUnavailable =
                  !demoMode &&
                  isCalendarRateCard &&
                  !isLiveRate &&
                  !hasMergedPrice &&
                  !marketLoading;
                const locationReady = demoMode || !needsMarketLocation;
                // Culls/broiler: always Yesterday | Today | Tomorrow. ₹ only for that exact date.
                const showPriceRow =
                  Boolean(rate) &&
                  (demoMode ||
                    (isPoultryCard && !marketLoading) ||
                    (card.id === "eggs" &&
                      locationReady &&
                      !marketLoading &&
                      !marketSyncMissing) ||
                    (!isCalendarRateCard &&
                      !rateUnavailable &&
                      (today !== null ||
                        yesterday !== null ||
                        tomorrow !== null ||
                        hasMergedPrice)));
                return (
                  <View
                    key={card.id}
                    style={{ width: rateColumns === 3 ? "33.333%" : "100%", paddingHorizontal: 6, paddingBottom: 12 }}
                  >
                    <Pressable
                      accessibilityLabel={t(card.title)}
                      accessibilityRole="button"
                      className="cursor-pointer"
                      onPress={() => setRateDetail({ id: card.id, window: "month" })}
                      style={{
                        flex: 1,
                        overflow: "hidden",
                        borderWidth: 1,
                        borderColor: theme.line,
                        borderRadius: 16,
                        backgroundColor: theme.card,
                      }}
                    >
                      <View
                        style={{
                          backgroundColor: card.background,
                          borderBottomWidth: 1,
                          borderBottomColor: theme.line,
                          paddingHorizontal: 12,
                          paddingVertical: 12,
                        }}
                      >
                        <View style={{ flexDirection: "row", alignItems: "center" }}>
                          <PictureSymbol name={card.icon} size={48} />
                          <View style={{ flex: 1, minWidth: 0, marginLeft: 10 }}>
                            <Text
                              style={{
                                color: card.color,
                                fontFamily: "Poppins_700Bold",
                                fontSize: 15,
                                textTransform: "uppercase",
                                letterSpacing: 0.4,
                              }}
                            >
                              {t(card.title)}
                            </Text>
                            {isLiveRate ? (
                              <Text style={{ marginTop: 2, color: UP, fontFamily: "Poppins_600SemiBold", fontSize: 11 }}>
                                {card.id === "eggs" ? "NECC" : t("Live")}
                                {liveZone ? ` · ${liveZone}` : ""}
                              </Text>
                            ) : null}
                          </View>
                          {rate ? (
                            <View style={{ flexDirection: "row", marginLeft: 6, gap: 6 }}>
                              {(
                                [
                                  ["month", monthDelta],
                                  ["year", yearDelta],
                                ] as const
                              ).map(([range, delta]) => {
                                const up = delta > 0;
                                const down = delta < 0;
                                return (
                                  <Pressable
                                    key={range}
                                    accessibilityLabel={`${t(card.title)} ${t(range === "month" ? "Month" : "Year")}`}
                                    accessibilityRole="button"
                                    className="cursor-pointer"
                                    onPress={() => setRateDetail({ id: card.id, window: range })}
                                    style={{
                                      minHeight: 32,
                                      justifyContent: "center",
                                      borderRadius: 10,
                                      backgroundColor: up ? "#DCFCE7" : down ? "#FEE2E2" : theme.card,
                                      borderWidth: 1,
                                      borderColor: up ? "#BBF7D0" : down ? "#FECACA" : theme.line,
                                      paddingHorizontal: 10,
                                    }}
                                  >
                                    <Text
                                      style={{
                                        color: up ? UP : down ? DOWN : theme.muted,
                                        fontFamily: "Poppins_700Bold",
                                        fontSize: 11,
                                        textTransform: "uppercase",
                                      }}
                                    >
                                      {t(range === "month" ? "Month" : "Year")}
                                    </Text>
                                  </Pressable>
                                );
                              })}
                            </View>
                          ) : null}
                        </View>
                      </View>

                      <View style={{ padding: 12 }}>
                        {isPoultryCard || showPriceRow ? (
                          <View style={{ flexDirection: "row", gap: 8 }}>
                            {(
                              [
                                ["Yesterday", yesterday, theme.ink] as const,
                                [
                                  "Today",
                                  today,
                                  today !== null
                                    ? quoteColor(today, yesterday ?? today, theme.ink)
                                    : theme.muted,
                                ] as const,
                                [
                                  "Tomorrow",
                                  tomorrow,
                                  tomorrow !== null && today !== null
                                    ? quoteColor(tomorrow, today, theme.ink)
                                    : theme.muted,
                                ] as const,
                              ]
                            ).map(([label, amount, color]) => (
                              <View
                                key={label}
                                style={{
                                  flex: 1,
                                  borderRadius: 12,
                                  backgroundColor: theme.cardSoft,
                                  paddingHorizontal: 8,
                                  paddingVertical: 10,
                                }}
                              >
                                <Text
                                  style={{
                                    color: theme.muted,
                                    fontFamily: "Poppins_500Medium",
                                    fontSize: 10,
                                    textTransform: "uppercase",
                                  }}
                                >
                                  {t(label)}
                                </Text>
                                <Text style={{ marginTop: 4, color, fontFamily: "Poppins_700Bold", fontSize: 17 }}>
                                  {amount !== null ? `₹${n(money(amount))}` : t("N/A")}
                                </Text>
                                {label === "Today" && today !== null && yesterday !== null ? (
                                  <Text
                                    style={{
                                      marginTop: 4,
                                      color: quoteColor(today, yesterday, theme.muted),
                                      fontFamily: "Poppins_600SemiBold",
                                      fontSize: 11,
                                    }}
                                  >
                                    {today > yesterday
                                      ? `↑ ₹${n(money(today - yesterday))}`
                                      : today < yesterday
                                        ? `↓ ₹${n(money(yesterday - today))}`
                                        : t("No change")}
                                  </Text>
                                ) : null}
                              </View>
                            ))}
                          </View>
                        ) : (
                          <Text style={{ color: theme.muted, fontFamily: "Poppins_400Regular", fontSize: 14 }}>
                            {rateUnavailable && !hasProfileLocation && card.id === "eggs"
                              ? t("Set location in My settings")
                              : isCalendarRateCard && rateUnavailable
                                ? t("No published rates for this zone yet")
                                : t("N/A")}
                          </Text>
                        )}
                      </View>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </SectionCard>

          <View
            style={{
              flexDirection: materialsBeside ? "row" : "column",
              alignItems: "flex-start",
              gap: materialsBeside ? 16 : 18,
            }}
          >
            <View
              style={{
                flex: materialsBeside ? 1.15 : undefined,
                width: materialsBeside ? undefined : "100%",
                minWidth: 0,
                gap: 18,
              }}
            >
              <SectionCard title="Farm Mitra" subtitle="Your farm records and daily flock tools" tone="navy">
                <View style={{ gap: 12 }}>
                  {/* Billing — separate module */}
                  <Pressable
                    accessibilityLabel={t("Billing software")}
                    onPress={() => open("/(tabs)/(farm)/billing")}
                    style={{
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: "#BFDBFE",
                      backgroundColor: "#EFF6FF",
                      padding: 14,
                      gap: 10,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <PictureSymbol name="sack" size={40} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ color: "#1E3A8A", fontFamily: "Poppins_700Bold", fontSize: 13, textTransform: "uppercase" }}>
                          {t("Billing software")}
                        </Text>
                        <Text style={{ marginTop: 3, color: "#1D4ED8", fontFamily: "Poppins_500Medium", fontSize: 12, lineHeight: 17 }}>
                          {t("Create and share customer invoices")}
                        </Text>
                      </View>
                      <Ionicons color="#1D4ED8" name="chevron-forward" size={18} />
                    </View>
                  </Pressable>

                  {isPoultryOwner && !demoMode ? (
                    <View
                      style={{
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: "#BBF7D0",
                        backgroundColor: "#F0FDF4",
                        padding: 12,
                        gap: 12,
                      }}
                    >
                      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                        <PictureSymbol name="chicken" size={36} />
                        <View style={{ flex: 1, minWidth: 140 }}>
                          <Text
                            style={{
                              color: "#14532D",
                              fontFamily: "Poppins_700Bold",
                              fontSize: 13,
                              textTransform: "uppercase",
                            }}
                          >
                            {t("Farm records")}
                          </Text>
                          <Text style={{ marginTop: 2, color: "#166534", fontFamily: "Poppins_500Medium", fontSize: 11, lineHeight: 16 }}>
                            {t("Shed flock summary — open Details for the record book.")}
                          </Text>
                        </View>
                        <Pressable
                          accessibilityLabel={t("Open flock records")}
                          onPress={() => open("/(tabs)/(farm)/records")}
                          style={{
                            minHeight: 36,
                            borderRadius: 10,
                            borderWidth: 1,
                            borderColor: "#15803D",
                            backgroundColor: theme.card,
                            paddingHorizontal: 12,
                            justifyContent: "center",
                          }}
                        >
                          <Text style={{ color: "#15803D", fontFamily: "Poppins_700Bold", fontSize: 11 }}>
                            {t("My Farm")}
                          </Text>
                        </Pressable>
                      </View>
                      <OwnerMitraDashboardPanel
                        error={mitraDashboardQuery.error}
                        farms={mitraDashboardQuery.data?.farms ?? []}
                        sheds={mitraDashboardQuery.data?.sheds ?? []}
                        isError={mitraDashboardQuery.isError}
                        isLoading={mitraDashboardQuery.isLoading}
                        recentSales={mitraDashboardQuery.data?.recent_sales ?? []}
                        totals={mitraDashboardQuery.data?.totals}
                      />
                    </View>
                  ) : (
                    <View
                      style={{
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: "#BBF7D0",
                        backgroundColor: "#F0FDF4",
                        padding: 12,
                        gap: 10,
                      }}
                    >
                      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                        <PictureSymbol name="chicken" size={36} />
                        <View style={{ flex: 1, minWidth: 140 }}>
                          <Text style={{ color: "#14532D", fontFamily: "Poppins_700Bold", fontSize: 13, textTransform: "uppercase" }}>
                            {t("Records summary")}
                          </Text>
                          {farmSummary && farmSummary.farmCount > 0 ? (
                            <Text style={{ marginTop: 2, color: "#166534", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                              {n(farmSummary.farmCount)} {t("farms")} · {n(farmSummary.shedCount)} {t("sheds")} · {n(farmSummary.liveBirds)}{" "}
                              {t("live birds")}
                              {farmSummary.recordDays > 0 ? ` · ${n(farmSummary.recordDays)} ${t("record days")}` : ""}
                            </Text>
                          ) : (
                            <Text style={{ marginTop: 2, color: "#166534", fontFamily: "Poppins_500Medium", fontSize: 11 }}>
                              {t("Add a farm and sheds to see live flock totals here.")}
                            </Text>
                          )}
                        </View>
                        <Pressable
                          accessibilityLabel={t("Open Farm Mitra")}
                          onPress={() => open("/(tabs)/(farm)/records")}
                          style={{
                            minHeight: 36,
                            borderRadius: 10,
                            backgroundColor: "#15803D",
                            paddingHorizontal: 12,
                            justifyContent: "center",
                          }}
                        >
                          <Text style={{ color: "#FFFFFF", fontFamily: "Poppins_700Bold", fontSize: 11 }}>{t("Open")}</Text>
                        </Pressable>
                      </View>

                      {farms.length ? (
                        <View
                          style={{
                            flexDirection: "row",
                            flexWrap: "wrap",
                            alignItems: "flex-start",
                            marginHorizontal: -5,
                          }}
                        >
                          {farms.map((farm) => {
                            const farmBirds = farm.sheds.reduce((sum, shed) => {
                              if (shed.flockBook) return sum + latestFlockSize(shed.flockBook);
                              return sum + (Number(String(shed.birds).replace(/,/g, "")) || 0);
                            }, 0);
                            const farmCols = width >= 560 ? 2 : 1;
                            return (
                              <View
                                key={farm.id}
                                style={{
                                  width: farmCols === 2 ? "50%" : "100%",
                                  padding: 5,
                                  alignSelf: "flex-start",
                                }}
                              >
                                <View
                                  style={{
                                    borderRadius: 12,
                                    borderWidth: 1,
                                    borderColor: "#BBF7D0",
                                    backgroundColor: theme.card,
                                    padding: 12,
                                    gap: 8,
                                  }}
                                >
                                  <Pressable onPress={() => open("/(tabs)/(farm)/records")}>
                                    <Text numberOfLines={2} style={{ color: "#0B2A5B", fontFamily: "Poppins_700Bold", fontSize: 14 }}>
                                      {farm.name}
                                    </Text>
                                    <Text style={{ marginTop: 2, color: theme.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                                      {farm.place || t("Farm")} · {n(farm.sheds.length)} {t("sheds")}
                                    </Text>
                                    <Text style={{ marginTop: 2, color: "#15803D", fontFamily: "Poppins_600SemiBold", fontSize: 12 }}>
                                      {n(farmBirds)} {t("live birds")}
                                    </Text>
                                  </Pressable>

                                  {farm.sheds.length ? (
                                    <View style={{ gap: 5 }}>
                                      {farm.sheds.map((shed) => {
                                        const recordDays = shed.flockBook?.dailyRecords?.length ?? 0;
                                        const birds = shed.flockBook
                                          ? latestFlockSize(shed.flockBook)
                                          : Number(String(shed.birds).replace(/,/g, "")) || 0;
                                        return (
                                          <Pressable
                                            key={shed.id}
                                            accessibilityLabel={`${t(shed.name)} ${t("record book")}`}
                                            onPress={() =>
                                              open(
                                                `/(tabs)/(farm)/shed-book?farmId=${encodeURIComponent(farm.id)}&shedId=${encodeURIComponent(shed.id)}` as Href,
                                              )
                                            }
                                            style={{
                                              borderRadius: 10,
                                              backgroundColor: "#F0FDF4",
                                              borderWidth: 1,
                                              borderColor: "#DCFCE7",
                                              paddingHorizontal: 8,
                                              paddingVertical: 8,
                                            }}
                                          >
                                            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                                              <PictureSymbol name="chicken" size={24} />
                                              <Text numberOfLines={1} style={{ flex: 1, color: "#14532D", fontFamily: "Poppins_700Bold", fontSize: 11 }}>
                                                {shed.name}
                                              </Text>
                                              <Ionicons color="#15803D" name="chevron-forward" size={14} />
                                            </View>
                                            <Text style={{ marginTop: 4, color: "#166534", fontFamily: "Poppins_500Medium", fontSize: 10 }}>
                                              {n(birds)} {t("birds")} · {n(recordDays)} {t("days")}
                                            </Text>
                                          </Pressable>
                                        );
                                      })}
                                    </View>
                                  ) : (
                                    <Text style={{ color: theme.muted, fontFamily: "Poppins_400Regular", fontSize: 11 }}>
                                      {t("No sheds yet — add a shed in Farm Mitra.")}
                                    </Text>
                                  )}
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      ) : null}
                    </View>
                  )}
                </View>
              </SectionCard>

              <SectionCard title="Services" subtitle="Now it is easy to find services for your poultry farm" tone="teal">
                {servicesGrid}
              </SectionCard>
            </View>

            <View
              style={{
                flex: materialsBeside ? 0.85 : undefined,
                width: materialsBeside ? undefined : "100%",
                minWidth: 0,
                gap: 18,
              }}
            >
              <SectionCard
                title="Raw material rate"
                subtitle="Energy, fiber, and protein sources — ₹ per kg"
                tone="green"
              >
                {(() => {
                  const materialRow = (item: (typeof rawMaterials)[number]) => (
                    <View
                      key={item.id}
                      style={{
                        minHeight: 30,
                        flexDirection: "row",
                        alignItems: "center",
                        borderRadius: 8,
                        backgroundColor: theme.card,
                        paddingHorizontal: 6,
                        paddingVertical: 4,
                        gap: 5,
                      }}
                    >
                      <PictureSymbol name={MATERIAL_PICTURE[item.id] ?? "sack"} size={22} />
                      <Text
                        numberOfLines={1}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          color: theme.ink,
                          fontFamily: "Poppins_600SemiBold",
                          fontSize: 10,
                        }}
                      >
                        {t(item.name)}
                      </Text>
                      <Text style={{ color: theme.primary, fontFamily: "Poppins_700Bold", fontSize: 11 }}>
                        ₹{n(String(item.price))}
                      </Text>
                    </View>
                  );

                  const categoryCard = (
                    groupId: "energy" | "fiber" | "protein",
                    opts?: { flex?: boolean; itemColumns?: boolean },
                  ) => {
                    const group = RAW_MATERIAL_GROUPS.find((g) => g.id === groupId);
                    if (!group) return null;
                    const rows = rawMaterials.filter((item) => item.group === groupId);
                    if (!rows.length) return null;
                    const twoCol = Boolean(opts?.itemColumns && materialPairBeside && rows.length > 3);
                    return (
                      <View
                        key={groupId}
                        style={{
                          flexGrow: opts?.flex ? 1 : undefined,
                          flexShrink: 1,
                          flexBasis: opts?.flex && materialPairBeside ? 130 : "100%",
                          minWidth: opts?.flex && materialPairBeside ? 110 : undefined,
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: theme.line,
                          backgroundColor: theme.cardSoft,
                          padding: 8,
                          gap: 6,
                        }}
                      >
                        <Text
                          style={{
                            color: theme.primary,
                            fontFamily: "Poppins_700Bold",
                            fontSize: 11,
                            textTransform: "uppercase",
                            letterSpacing: 0.4,
                          }}
                        >
                          {t(group.title)}
                        </Text>
                        {twoCol ? (
                          <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -2 }}>
                            {rows.map((item) => (
                              <View key={item.id} style={{ width: "50%", paddingHorizontal: 2, paddingBottom: 4 }}>
                                {materialRow(item)}
                              </View>
                            ))}
                          </View>
                        ) : (
                          <View style={{ gap: 4 }}>{rows.map((item) => materialRow(item))}</View>
                        )}
                      </View>
                    );
                  };

                  return (
                    <View style={{ gap: 8 }}>
                      {categoryCard("protein", { itemColumns: true })}
                      <View
                        style={{
                          flexDirection: materialPairBeside ? "row" : "column",
                          alignItems: "flex-start",
                          gap: 8,
                        }}
                      >
                        {categoryCard("energy", { flex: true, itemColumns: true })}
                        {categoryCard("fiber", { flex: true })}
                      </View>
                    </View>
                  );
                })()}
              </SectionCard>

              <SectionCard title="Marketplace" subtitle="Buy and sell poultry products near you" tone="blue">
                <View style={{ gap: 12 }}>
                  <Pressable
                    accessibilityLabel={t("Seller")}
                    accessibilityRole="button"
                    className="cursor-pointer"
                    onPress={() => open("/(tabs)/(marketplace)/feed?mode=sell")}
                    style={{
                      minHeight: 76,
                      borderRadius: 14,
                      backgroundColor: "#F3E8FF",
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      flexDirection: "row",
                      alignItems: "center",
                    }}
                  >
                    <PictureSymbol name="shop" size={40} />
                    <View style={{ flex: 1, marginLeft: 10, minWidth: 0 }}>
                      <Text
                        style={{
                          color: "#6B21A8",
                          fontFamily: "Poppins_700Bold",
                          fontSize: 13,
                          textTransform: "uppercase",
                        }}
                      >
                        {t("Seller")}
                      </Text>
                      <Text style={{ marginTop: 2, color: "#6B21A8", fontFamily: "Poppins_500Medium", fontSize: 12, lineHeight: 17 }}>
                        {t("List a product with a photo and a price")}
                      </Text>
                    </View>
                    <Ionicons color="#6B21A8" name="chevron-forward" size={18} />
                  </Pressable>

                  <View style={{ borderRadius: 14, backgroundColor: "#E0F2FE", padding: 12 }}>
                    <Pressable
                      accessibilityLabel={t("Purchase")}
                      accessibilityRole="button"
                      className="cursor-pointer"
                      onPress={() => open("/(tabs)/(marketplace)/feed")}
                      style={{ flexDirection: "row", alignItems: "center", marginBottom: 10 }}
                    >
                      <PictureSymbol name="cart" size={40} />
                      <View style={{ flex: 1, marginLeft: 10, minWidth: 0 }}>
                        <Text
                          style={{
                            color: "#0C4A6E",
                            fontFamily: "Poppins_700Bold",
                            fontSize: 13,
                            textTransform: "uppercase",
                          }}
                        >
                          {t("Purchase")}
                        </Text>
                        <Text style={{ marginTop: 2, color: "#0C4A6E", fontFamily: "Poppins_500Medium", fontSize: 12 }}>
                          {t("Browse marketplace")}
                        </Text>
                      </View>
                      <Ionicons color="#0C4A6E" name="chevron-forward" size={18} />
                    </Pressable>

                    <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 }}>
                      {previewProducts.map((product) => (
                        <View key={product.id} style={{ width: "50%", padding: 4 }}>
                          <Pressable
                            accessibilityLabel={t(product.name)}
                            accessibilityRole="button"
                            className="cursor-pointer"
                            onPress={() => open("/(tabs)/(marketplace)/feed")}
                            style={{
                              borderRadius: 12,
                              backgroundColor: theme.card,
                              paddingHorizontal: 10,
                              paddingVertical: 10,
                            }}
                          >
                            <View style={{ flexDirection: "row", alignItems: "center" }}>
                              <PictureSymbol name={product.picture as PictureName} size={40} />
                              <View style={{ flex: 1 }} />
                              <Text
                                style={{
                                  color: theme.primary,
                                  fontFamily: "Poppins_700Bold",
                                  fontSize: 14,
                                  paddingLeft: 8,
                                }}
                              >
                                ₹{n(product.price)}
                              </Text>
                            </View>
                            <Text
                              numberOfLines={2}
                              style={{
                                marginTop: 8,
                                color: theme.ink,
                                fontFamily: "Poppins_600SemiBold",
                                fontSize: 12,
                                lineHeight: 16,
                              }}
                            >
                              {t(product.name)}
                            </Text>
                            <Text style={{ marginTop: 3, color: theme.muted, fontFamily: "Poppins_500Medium", fontSize: 10 }}>
                              {t(product.category)}
                            </Text>
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  </View>
                </View>
              </SectionCard>
            </View>
          </View>
        </View>
      </ScrollView>
      <RateTicker items={tickerItems} />
      {detailCard && rateDetail ? (
        <RateDetailModal
          demoRate={detailRate}
          icon={detailCard.icon}
          initialWindow={rateDetail.window}
          liveEnabled={!demoMode}
          onClose={() => setRateDetail(null)}
          rateId={rateDetail.id}
          title={detailCard.title}
          visible
        />
      ) : null}
    </SafeAreaView>
  );
}
