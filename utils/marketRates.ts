import type { MarketDashboardResponse, MarketRateCard } from "../services/marketService";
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

export function parseMarketAmount(raw: string | undefined): number | null {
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

/** True when the API card has any price the UI can show (today or published series). */
export function apiCardHasDisplayablePrice(card: MarketRateCard | undefined): boolean {
  if (!card) return false;
  if (parseMarketAmount(card.value) !== null) return true;
  if (parseMarketAmount(card.previousValue) !== null) return true;
  if (parseMarketAmount(card.nextValue) !== null) return true;
  if (card.month?.some((n) => Number.isFinite(n))) return true;
  if (card.year?.some((n) => Number.isFinite(n))) return true;
  if (card.history?.some((n) => Number.isFinite(n))) return true;
  return false;
}

function mapApiCardToRate(shell: AdminDemoRate, live: MarketRateCard): AdminDemoRate {
  // Exact calendar days only: no entry for a day means N/A (never fill from month/year series).
  const value = live.value?.trim() ?? "";
  const previousValue = live.previousValue?.trim() ?? "";

  return {
    ...shell,
    title: live.title || shell.title,
    unit: live.unit || shell.unit,
    value,
    previousValue,
    nextValue: live.nextValue?.trim() ?? "",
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
  const card = data?.rates?.find((item) => item.id === id);
  // Do not require today's value — admin/NECC sheets may only have prior days in the series.
  return apiCardHasDisplayablePrice(card);
}

export function hasDynamicMarketValue(rate: AdminDemoRate | undefined): boolean {
  if (!rate) return false;
  if (parseMarketAmount(rate.value) !== null) return true;
  if (parseMarketAmount(rate.previousValue) !== null) return true;
  if (parseMarketAmount(rate.nextValue) !== null) return true;
  if (rate.month?.some((n) => Number.isFinite(n))) return true;
  return false;
}

export function hasMarketRateCard(
  id: string,
  data: MarketDashboardResponse | undefined,
): boolean {
  const card = data?.rates?.find((item) => item.id === id);
  return apiCardHasDisplayablePrice(card);
}

/** Culls/broilers may show calendar hints (prev/next) before today is published. */
export function hasPoultryCalendarHint(rate: AdminDemoRate | undefined): boolean {
  if (!rate || (rate.id !== "culls" && rate.id !== "broilers")) return false;
  if (parseMarketAmount(rate.previousValue) !== null) return true;
  if (parseMarketAmount(rate.nextValue) !== null) return true;
  return rate.month?.some((n) => Number.isFinite(n)) ?? false;
}

export function shouldShowMarketTriplet(
  id: string,
  demoMode: boolean,
  data: MarketDashboardResponse | undefined,
  rate: AdminDemoRate,
): boolean {
  if (demoMode) return parseMarketAmount(rate.value) !== null;
  if (id === "eggs" || id === "culls" || id === "broilers") {
    return (
      hasDynamicMarketValue(rate) || hasMarketRateCard(id, data) || hasPoultryCalendarHint(rate)
    );
  }
  return hasDynamicMarketValue(rate);
}

/** Prefer API ticker value; if blank, use merged card display value. */
export function resolveTickerDisplayValue(
  tickerValue: string | undefined,
  rate: AdminDemoRate | undefined,
): string | null {
  const fromTicker = parseMarketAmount(tickerValue);
  if (fromTicker !== null) return String(fromTicker);
  const fromRate = parseMarketAmount(rate?.value);
  if (fromRate !== null) return String(fromRate);
  return null;
}