import type {
  MarketDashboardResponse,
  MarketPoultrySheetResponse,
  MarketRateCard,
} from "../services/marketService";
import type { AdminDemoRate } from "../store/useAdminDemoStore";

export const MARKET_LIVE_PRODUCT_IDS = ["eggs", "culls", "broilers"] as const;
export type MarketLiveProductId = (typeof MARKET_LIVE_PRODUCT_IDS)[number];

const LIVE_ID_SET = new Set<string>(MARKET_LIVE_PRODUCT_IDS);

/** Layout for signed-in users — titles/units only, never sample prices. */
export const MARKET_RATE_LAYOUT: AdminDemoRate[] = [
  {
    id: "eggs",
    title: "Eggs",
    unit: "per tray",
    value: "",
    previousValue: "",
    nextValue: "",
    month: [],
    year: [],
    history: [],
  },
  {
    id: "culls",
    title: "Culls birds",
    unit: "per bird",
    value: "",
    previousValue: "",
    nextValue: "",
    month: [],
    year: [],
    history: [],
  },
  {
    id: "broilers",
    title: "Broilers",
    unit: "per kg",
    value: "",
    previousValue: "",
    nextValue: "",
    month: [],
    year: [],
    history: [],
  },
  {
    id: "feed",
    title: "Feed raw materials",
    unit: "per kg",
    value: "",
    previousValue: "",
    nextValue: "",
    month: [],
    year: [],
    history: [],
  },
];

export function parseMarketAmount(raw: string | null | undefined): number | null {
  const text = raw?.trim();
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

/** UI shell: titles/units only — no prices (used when API is missing). */
function emptyRateShell(rate: AdminDemoRate): AdminDemoRate {
  return {
    ...rate,
    value: "",
    previousValue: "",
    nextValue: "",
    month: [],
    year: [],
    history: [],
  };
}

function mapApiCardToRate(shell: AdminDemoRate, live: MarketRateCard): AdminDemoRate {
  const value = live.value?.trim() ?? "";
  const previousValue = live.previousValue?.trim() ?? "";
  return {
    ...shell,
    title: live.title || shell.title,
    unit: live.unit || shell.unit,
    value,
    previousValue,
    nextValue: live.nextValue ?? "",
    month: [...(live.month ?? [])],
    year: [...(live.year ?? [])],
    history: [...(live.history ?? [])],
  };
}

/**
 * Live auth: eggs / culls / broilers come only from `/market/dashboard` (never static store prices).
 * Feed has no backend yet — shown empty until connected.
 */
export function mergeLiveMarketRates(
  layoutRates: AdminDemoRate[],
  data: MarketDashboardResponse | undefined,
  demoMode: boolean,
): AdminDemoRate[] {
  if (demoMode) return layoutRates;

  const base = layoutRates.map((rate) => emptyRateShell(rate));
  const liveById = new Map(data?.rates?.map((item) => [item.id, item]) ?? []);

  return base.map((shell) => {
    if (!LIVE_ID_SET.has(shell.id)) return shell;
    const live = liveById.get(shell.id);
    return live ? mapApiCardToRate(shell, live) : shell;
  });
}

export function isLiveMarketRateId(
  id: string,
  demoMode: boolean,
  data: MarketDashboardResponse | undefined,
): boolean {
  if (demoMode || !LIVE_ID_SET.has(id)) return false;
  return hasMarketRateCard(id, data);
}

/** Show yesterday / today / tomorrow row (strict calendar; today may be blank). */
export function shouldShowMarketTriplet(
  cardId: string,
  demoMode: boolean,
  data: MarketDashboardResponse | undefined,
  rate: AdminDemoRate | undefined,
  opts?: { poultrySheet?: MarketPoultrySheetResponse },
): boolean {
  if (cardId === "feed") return Boolean(parseMarketAmount(rate?.value));
  if (!LIVE_ID_SET.has(cardId)) return Boolean(parseMarketAmount(rate?.value));
  if (demoMode) return parseMarketAmount(rate?.value) !== null;
  if (cardId === "culls" || cardId === "broilers") {
    if (hubHasPoultryProduct(cardId, data, opts?.poultrySheet)) return true;
  } else if (hasMarketRateCard(cardId, data)) {
    return true;
  }
  return (
    parseMarketAmount(rate?.value) !== null ||
    parseMarketAmount(rate?.previousValue) !== null ||
    parseMarketAmount(rate?.nextValue) !== null
  );
}

export function hasDynamicMarketValue(rate: AdminDemoRate | undefined): boolean {
  return parseMarketAmount(rate?.value) !== null;
}

/** Dashboard returned this product (even if today is N/A on the strict IST calendar). */
export function hasMarketRateCard(
  id: string,
  data: MarketDashboardResponse | undefined,
): boolean {
  return Boolean(data?.rates?.some((item) => item.id === id));
}

export function hasPoultryCalendarHint(rate: AdminDemoRate | undefined): boolean {
  if (!rate) return false;
  return (
    parseMarketAmount(rate.previousValue) !== null ||
    parseMarketAmount(rate.nextValue) !== null ||
    (rate.history?.length ?? 0) > 0
  );
}

export function poultrySheetHasDays(sheet: MarketPoultrySheetResponse | undefined): boolean {
  return Array.isArray(sheet?.days) && sheet.days.length > 0;
}

/** IST calendar y/t/t from poultry sheet API (strict; per-hub). */
export function poultryCalendarTriplet(
  sheet: MarketPoultrySheetResponse | undefined,
  istDay: number,
): { yesterday: number | null; today: number | null; tomorrow: number | null } {
  if (!sheet) {
    return { yesterday: null, today: null, tomorrow: null };
  }
  const fromFields = {
    yesterday: parseMarketAmount(sheet.yesterday),
    today: parseMarketAmount(sheet.today),
    tomorrow: parseMarketAmount(sheet.tomorrow),
  };
  if (fromFields.yesterday !== null || fromFields.today !== null || fromFields.tomorrow !== null) {
    return fromFields;
  }
  if (!istDay || !Array.isArray(sheet.days)) {
    return fromFields;
  }
  const byDay = new Map(sheet.days.map((row) => [row.day, row.price] as const));
  const pick = (day: number) => parseMarketAmount(byDay.get(day));
  return {
    yesterday: pick(istDay - 1),
    today: pick(istDay),
    tomorrow: pick(istDay + 1),
  };
}

export function hubHasPoultryProduct(
  productId: "culls" | "broilers",
  data: MarketDashboardResponse | undefined,
  sheet: MarketPoultrySheetResponse | undefined,
): boolean {
  return hasMarketRateCard(productId, data) || poultrySheetHasDays(sheet);
}