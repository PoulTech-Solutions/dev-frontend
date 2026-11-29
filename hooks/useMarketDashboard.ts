import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLiveMarketApiEnabled } from "./useMarketDemoMode";
import {
  fetchCitiesToday,
  fetchEggCompare,
  fetchEggCoverage,
  fetchEggSheet,
  fetchEggTrend,
  fetchPoultryCoverage,
  fetchPoultrySheet,
  fetchPoultryTrend,
  fetchAdminDistrictHubs,
  fetchMarketDashboard,
  fetchMarketZones,
  fetchPoultryRates,
  setMarketZonePreference,
  upsertPoultryRates,
  type ManualPoultryRateUpsertRequest,
} from "../services/marketService";
import { useAuthStore } from "../store/useAuthStore";

function useLiveMarketEnabled(extra = true) {
  return useLiveMarketApiEnabled(extra);
}

/** Calendar date in Asia/Kolkata (for NECC today / y-t-t). */
export function marketIstToday(reference = new Date()): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(reference);
  return {
    year: Number(parts.find((p) => p.type === "year")?.value ?? 0),
    month: Number(parts.find((p) => p.type === "month")?.value ?? 0),
    day: Number(parts.find((p) => p.type === "day")?.value ?? 0),
  };
}

export function marketIstYearMonth(reference = new Date()) {
  const { year, month } = marketIstToday(reference);
  return { year, month };
}

export function useMarketDashboard(
  zone?: string | null,
  enabled = true,
  opts?: { refetchInterval?: number },
) {
  const canFetch = useLiveMarketEnabled(enabled);

  return useQuery({
    queryKey: ["market", "dashboard", zone ?? "default"],
    queryFn: () => fetchMarketDashboard(zone || undefined),
    enabled: canFetch,
    staleTime: 60_000,
    refetchInterval: opts?.refetchInterval,
    refetchOnMount: zone ? "always" : false,
    retry: 1,
  });
}

export function useMarketZones(enabled = true) {
  const canFetch = useLiveMarketEnabled(enabled);

  return useQuery({
    queryKey: ["market", "zones"],
    queryFn: () => fetchMarketZones(false),
    enabled: canFetch,
    staleTime: 5 * 60_000,
  });
}

export function useCitiesToday(enabled = true) {
  const canFetch = useLiveMarketEnabled(enabled);

  return useQuery({
    queryKey: ["market", "cities-today"],
    queryFn: () => fetchCitiesToday(),
    enabled: canFetch,
    staleTime: 60_000,
  });
}

export function useEggCompare(zones: string[], enabled = true) {
  const canFetch = useLiveMarketEnabled(enabled && zones.length > 0);

  return useQuery({
    queryKey: ["market", "eggs-compare", [...zones].sort().join(",")],
    queryFn: () => fetchEggCompare(zones),
    enabled: canFetch,
    staleTime: 60_000,
  });
}

export function useEggCoverage(zone: string | null | undefined, enabled = true) {
  const canFetch = useLiveMarketEnabled(enabled && Boolean(zone));

  return useQuery({
    queryKey: ["market", "coverage", zone],
    queryFn: () => fetchEggCoverage(zone!),
    enabled: canFetch,
    staleTime: 5 * 60_000,
  });
}

export function useEggTrend(
  zone: string | null | undefined,
  window: "days" | "month" | "year",
  enabled = true,
  opts?: { year?: number; month?: number; week?: number },
) {
  const canFetch = useLiveMarketEnabled(enabled && Boolean(zone));

  return useQuery({
    queryKey: ["market", "trend", zone, window, opts?.year, opts?.month, opts?.week],
    queryFn: () =>
      fetchEggTrend(zone!, window, {
        year: opts?.year,
        month: opts?.month,
        week: opts?.week,
      }),
    enabled: canFetch,
    staleTime: 60_000,
  });
}

export function useEggSheet(
  zone: string | null | undefined,
  year: number,
  month: number,
  enabled = true,
  opts?: { triplet?: boolean },
) {
  const canFetch = useLiveMarketEnabled(enabled && Boolean(zone));

  return useQuery({
    queryKey: ["market", "sheet", zone, year, month, opts?.triplet ? "live" : "hist"],
    queryFn: () => fetchEggSheet(zone!, year, month),
    enabled: canFetch,
    staleTime: opts?.triplet ? 0 : 60_000,
    refetchOnMount: opts?.triplet ? "always" : false,
  });
}

export function usePoultryCoverage(
  product: "culls" | "broilers" | null,
  zone: string | null | undefined,
  enabled = true,
) {
  const canFetch = useLiveMarketEnabled(enabled && Boolean(product && zone));

  return useQuery({
    queryKey: ["market", "poultry-coverage", product, zone],
    queryFn: () => fetchPoultryCoverage(product!, zone!),
    enabled: canFetch,
    staleTime: 5 * 60_000,
  });
}

export function usePoultryTrend(
  product: "culls" | "broilers" | null,
  zone: string | null | undefined,
  window: "days" | "month" | "year",
  enabled = true,
  opts?: { year?: number; month?: number; week?: number },
) {
  const canFetch = useLiveMarketEnabled(enabled && Boolean(product && zone));

  return useQuery({
    queryKey: ["market", "poultry-trend", product, zone, window, opts?.year, opts?.month, opts?.week],
    queryFn: () =>
      fetchPoultryTrend(product!, zone!, window, {
        year: opts?.year,
        month: opts?.month,
        week: opts?.week,
      }),
    enabled: canFetch,
    staleTime: 60_000,
  });
}

export function usePoultrySheet(
  product: "culls" | "broilers" | null,
  zone: string | null | undefined,
  year: number,
  month: number,
  enabled = true,
  opts?: { triplet?: boolean },
) {
  const canFetch = useLiveMarketEnabled(enabled && Boolean(product && zone));

  return useQuery({
    queryKey: ["market", "poultry-sheet", product, zone, year, month, opts?.triplet ? "live" : "hist"],
    queryFn: () => fetchPoultrySheet(product!, zone!, year, month),
    enabled: canFetch,
    staleTime: opts?.triplet ? 0 : 60_000,
    refetchOnMount: opts?.triplet ? "always" : false,
  });
}

export function useSetMarketZone() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (zone: string) => setMarketZonePreference(zone),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["market"] });
    },
  });
}

export function useAdminDistrictHubs(
  params: { q?: string; state?: string; hub?: string; limit?: number; offset?: number },
  enabled = true,
) {
  const canFetch = useLiveMarketEnabled(enabled);
  return useQuery({
    queryKey: [
      "market",
      "admin-district-hubs",
      params.q ?? "",
      params.state ?? "",
      params.hub ?? "",
      params.limit ?? 50,
      params.offset ?? 0,
    ],
    queryFn: () => fetchAdminDistrictHubs(params),
    enabled: canFetch,
    staleTime: 60_000,
  });
}

export function usePoultryRates(
  product: "culls" | "broilers" | null,
  zone: string | null,
  enabled = true,
) {
  const canFetch = useLiveMarketEnabled(enabled && Boolean(product && zone));
  return useQuery({
    queryKey: ["market", "poultry-rates", product, zone],
    queryFn: () => fetchPoultryRates(product!, zone!),
    enabled: canFetch,
    staleTime: 30_000,
  });
}

export function useUpsertPoultryRates() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ManualPoultryRateUpsertRequest) => upsertPoultryRates(body),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["market"] });
    },
  });
}
