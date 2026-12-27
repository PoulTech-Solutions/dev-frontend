import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Only real server ids go into /mitra/units/{id} and /mitra/farms/{id}.
 * Route params can be the string "null", and old offline records use ids like "shed-123";
 * the API answers both with 422 (not a UUID), so skip the call instead.
 */
export function mitraUnitIdReady(unitId: string | null | undefined): unitId is string {
  return typeof unitId === "string" && UUID_RE.test(unitId);
}
import {
  createBillingSale,
  createBillingCustomer,
  listBillingCustomers,
  voidBillingInvoice,
  createExpense,
  createFarmUnit,
  createGstRateSlab,
  createHatcheryBatch,
  deleteBillingSale,
  deleteExpense,
  deleteFarmUnit,
  deleteGstRateSlab,
  deleteHatcheryBatch,
  exportFarmUnit,
  fetchFarmCustomerPriorBalance,
  fetchMitraDashboard,
  fetchProfitSummary,
  getBillingSettings,
  getBillingInventory,
  listBillingSales,
  listExpenses,
  listFarmTypes,
  listFarmUnits,
  listGstRateSlabs,
  listHatcheryBatches,
  listMitraFarms,
  listTrashedFarmUnits,
  listTrashedFarms,
  purgeFarmUnit,
  purgeMitraFarm,
  restoreFarmUnit,
  restoreMitraFarm,
  updateBillingSale,
  updateExpense,
  updateFarmUnit,
  updateGstRateSlab,
  updateHatcheryBatch,
  upsertBillingSettings,
  type BillingSaleCreateRequest,
  type BillingSaleUpdateRequest,
  type ExpenseUpdateRequest,
  type FarmUnitCreateRequest,
  type FarmUnitUpdateRequest,
  type UnitBillingSettingsUpsert,
} from "../services/mitraService";
import { useLiveMarketApiEnabled } from "./useMarketDemoMode";

export function useMitraDashboard(
  enabled = true,
  params?: { from_date?: string; to_date?: string; recent_limit?: number },
) {
  const live = useLiveMarketApiEnabled(enabled);
  return useQuery({
    queryKey: ["mitra", "dashboard", params?.from_date ?? null, params?.to_date ?? null],
    queryFn: () => fetchMitraDashboard(params),
    enabled: live,
    staleTime: 20_000,
  });
}

export function useMitraFarmTypes(enabled = true) {
  const live = useLiveMarketApiEnabled(enabled);
  return useQuery({
    queryKey: ["mitra", "farm-types"],
    queryFn: listFarmTypes,
    enabled: live,
    staleTime: 300_000,
  });
}

export function useMitraUnits(enabled = true) {
  const live = useLiveMarketApiEnabled(enabled);
  return useQuery({
    queryKey: ["mitra", "units"],
    queryFn: listFarmUnits,
    enabled: live,
    staleTime: 30_000,
  });
}

export function useMitraFarms(enabled = true) {
  const live = useLiveMarketApiEnabled(enabled);
  return useQuery({
    queryKey: ["mitra", "farms"],
    queryFn: listMitraFarms,
    enabled: live,
    staleTime: 30_000,
  });
}

export function useMitraTrashedUnits(enabled = true) {
  const live = useLiveMarketApiEnabled(enabled);
  return useQuery({
    queryKey: ["mitra", "units", "trash"],
    queryFn: listTrashedFarmUnits,
    enabled: live,
    staleTime: 15_000,
  });
}

export function useMitraTrashedFarms(enabled = true) {
  const live = useLiveMarketApiEnabled(enabled);
  return useQuery({
    queryKey: ["mitra", "farms", "trash"],
    queryFn: listTrashedFarms,
    enabled: live,
    staleTime: 15_000,
  });
}

export function useCreateMitraUnit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: FarmUnitCreateRequest) => createFarmUnit(body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "units"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "farms"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "dashboard"] });
    },
  });
}

export function useUpdateMitraUnit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ unitId, body }: { unitId: string; body: FarmUnitUpdateRequest }) =>
      updateFarmUnit(unitId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "units"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "farms"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "dashboard"] });
    },
  });
}

export function useDeleteMitraUnit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (unitId: string) => deleteFarmUnit(unitId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "units"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "farms"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "units", "trash"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "dashboard"] });
    },
  });
}

export function useRestoreMitraFarm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (farmId: string) => restoreMitraFarm(farmId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "farms"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "farms", "trash"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "dashboard"] });
    },
  });
}

export function usePurgeMitraFarm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (farmId: string) => purgeMitraFarm(farmId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "farms"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "farms", "trash"] });
    },
  });
}

export function useRestoreMitraUnit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (unitId: string) => restoreFarmUnit(unitId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "units"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "farms"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "units", "trash"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "dashboard"] });
    },
  });
}

export function usePurgeMitraUnit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (unitId: string) => purgeFarmUnit(unitId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "units"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "farms"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "units", "trash"] });
    },
  });
}

export function useMitraBilling(unitId: string | null | undefined, enabled = true) {
  const ready = mitraUnitIdReady(unitId);
  const live = useLiveMarketApiEnabled(enabled && ready);
  return useQuery({
    queryKey: ["mitra", "billing", ready ? unitId : "none"],
    queryFn: () => listBillingSales(unitId!, { limit: 200 }),
    enabled: live && ready,
    staleTime: 20_000,
  });
}

export function useMitraBillingInventory(unitId: string | null | undefined, enabled = true) {
  const ready = mitraUnitIdReady(unitId);
  const live = useLiveMarketApiEnabled(enabled && ready);
  return useQuery({
    queryKey: ["mitra", "billing-inventory", ready ? unitId : "none"],
    queryFn: () => getBillingInventory(unitId!),
    enabled: live && ready,
    staleTime: 15_000,
  });
}

export function useBillingCustomers(search: string, enabled = true) {
  const live = useLiveMarketApiEnabled(enabled);
  const q = search.trim();
  return useQuery({
    queryKey: ["mitra", "billing-customers", q],
    queryFn: () => listBillingCustomers({ q: q || undefined, limit: 12 }),
    enabled: live && q.length >= 2,
    staleTime: 30_000,
  });
}

export function useFarmCustomerPriorBalance(
  farmId: string | null | undefined,
  customerId: string | null | undefined,
  enabled = true,
) {
  const live = useLiveMarketApiEnabled(enabled);
  return useQuery({
    queryKey: ["mitra", "farm-customer-prior", farmId, customerId],
    queryFn: () => fetchFarmCustomerPriorBalance(farmId!, customerId!),
    enabled: live && mitraUnitIdReady(farmId) && mitraUnitIdReady(customerId),
    staleTime: 15_000,
  });
}

export function useCreateMitraBilling(unitId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: BillingSaleCreateRequest) => {
      if (!unitId) throw new Error("Select a farm unit first");
      return createBillingSale(unitId, body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "billing", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "billing-inventory", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "profit", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "dashboard"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "record-book"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "farm-customer-prior"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "billing-customers"] });
    },
  });
}

export function useVoidMitraBilling(unitId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (invoiceNo: string) => {
      if (!unitId) throw new Error("Select a farm unit first");
      return voidBillingInvoice(unitId, invoiceNo);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "billing", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "billing-inventory", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "profit", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "dashboard"] });
      void qc.invalidateQueries({ queryKey: ["mitra", "record-book"] });
    },
  });
}

export function useSaveBillingCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createBillingCustomer,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "billing-customers"] });
    },
  });
}

export function useUpdateMitraBilling(unitId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ saleId, body }: { saleId: string; body: BillingSaleUpdateRequest }) => {
      if (!unitId) throw new Error("Select a farm unit first");
      return updateBillingSale(unitId, saleId, body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "billing", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "profit", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "dashboard"] });
    },
  });
}

export function useDeleteMitraBilling(unitId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (saleId: string) => {
      if (!unitId) throw new Error("Select a farm unit first");
      return deleteBillingSale(unitId, saleId);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "billing", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "profit", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "dashboard"] });
    },
  });
}

export function useMitraExpenses(unitId: string | null | undefined, enabled = true) {
  const live = useLiveMarketApiEnabled(enabled && Boolean(unitId));
  return useQuery({
    queryKey: ["mitra", "expenses", unitId],
    queryFn: () => listExpenses(unitId!, { limit: 200 }),
    enabled: live && mitraUnitIdReady(unitId),
    staleTime: 20_000,
  });
}

export function useCreateMitraExpense(unitId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      expense_date: string;
      supplier: string;
      category: string;
      description: string;
      amount_inr: number;
      paid_inr?: number;
    }) => {
      if (!unitId) throw new Error("Select a farm unit first");
      return createExpense(unitId, body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "expenses", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "profit", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "dashboard"] });
    },
  });
}

export function useUpdateMitraExpense(unitId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ expenseId, body }: { expenseId: string; body: ExpenseUpdateRequest }) => {
      if (!unitId) throw new Error("Select a farm unit first");
      return updateExpense(unitId, expenseId, body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "expenses", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "profit", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "dashboard"] });
    },
  });
}

export function useDeleteMitraExpense(unitId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (expenseId: string) => {
      if (!unitId) throw new Error("Select a farm unit first");
      return deleteExpense(unitId, expenseId);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "expenses", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "profit", unitId] });
      void qc.invalidateQueries({ queryKey: ["mitra", "dashboard"] });
    },
  });
}

export function useMitraProfit(unitId: string | null | undefined, enabled = true) {
  const live = useLiveMarketApiEnabled(enabled && Boolean(unitId));
  return useQuery({
    queryKey: ["mitra", "profit", unitId],
    queryFn: () => fetchProfitSummary(unitId!),
    enabled: live && mitraUnitIdReady(unitId),
    staleTime: 20_000,
  });
}

export function useMitraHatcheryBatches(unitId: string | null | undefined, enabled = true) {
  const live = useLiveMarketApiEnabled(enabled && Boolean(unitId));
  return useQuery({
    queryKey: ["mitra", "hatchery", unitId],
    queryFn: () => listHatcheryBatches(unitId!, { limit: 100 }),
    enabled: live && mitraUnitIdReady(unitId),
    staleTime: 20_000,
  });
}

export function useCreateHatcheryBatch(unitId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { batch_code?: string; data: Record<string, unknown> }) => {
      if (!unitId) throw new Error("Select a hatchery unit first");
      return createHatcheryBatch(unitId, body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "hatchery", unitId] });
    },
  });
}

export function useUpdateHatcheryBatch(unitId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      batchId,
      body,
    }: {
      batchId: string;
      body: { batch_code?: string; data: Record<string, unknown> };
    }) => {
      if (!unitId) throw new Error("Select a hatchery unit first");
      return updateHatcheryBatch(unitId, batchId, body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "hatchery", unitId] });
    },
  });
}

export function useDeleteHatcheryBatch(unitId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (batchId: string) => {
      if (!unitId) throw new Error("Select a hatchery unit first");
      return deleteHatcheryBatch(unitId, batchId);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "hatchery", unitId] });
    },
  });
}

export function useMitraBillingSettings(unitId: string | null | undefined, enabled = true) {
  const live = useLiveMarketApiEnabled(enabled && Boolean(unitId));
  return useQuery({
    queryKey: ["mitra", "billing-settings", unitId],
    queryFn: () => getBillingSettings(unitId!),
    enabled: live && mitraUnitIdReady(unitId),
    staleTime: 30_000,
  });
}

export function useUpsertMitraBillingSettings(unitId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UnitBillingSettingsUpsert) => {
      if (!unitId) throw new Error("Select a farm unit first");
      return upsertBillingSettings(unitId, body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "billing-settings", unitId] });
    },
  });
}

export function useMitraGstSlabs(enabled = true) {
  const live = useLiveMarketApiEnabled(enabled);
  return useQuery({
    queryKey: ["mitra", "gst-slabs"],
    queryFn: () => listGstRateSlabs({ limit: 100, active_only: false }),
    enabled: live,
    staleTime: 60_000,
  });
}

export function useCreateMitraGstSlab() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createGstRateSlab,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "gst-slabs"] });
    },
  });
}

export function useUpdateMitraGstSlab() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      slabId,
      body,
    }: {
      slabId: string;
      body: Partial<{
        hsn_sac: string;
        label: string;
        gst_rate_pct: number;
        effective_from: string | null;
        is_active: boolean;
        notes: string | null;
      }>;
    }) => updateGstRateSlab(slabId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "gst-slabs"] });
    },
  });
}

export function useDeleteMitraGstSlab() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteGstRateSlab,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["mitra", "gst-slabs"] });
    },
  });
}

export function useExportMitraUnit() {
  return useMutation({
    mutationFn: ({
      unitId,
      format,
    }: {
      unitId: string;
      format?: "csv" | "json";
    }) => exportFarmUnit(unitId, { format: format ?? "csv", include_daily: true }),
  });
}
