import { api } from "./api";

export type FarmUnitType =
  | "layer"
  | "broiler"
  | "pullet"
  | "breeder"
  | "hatchery"
  | "kadaknath"
  | "duck_layer"
  | "duck_meat"
  | "quail"
  | "turkey"
  | "desi";

export interface FarmUnit {
  id: string;
  farm_id: string;
  name: string;
  farm_type: FarmUnitType;
  contact_phone: string;
  state: string;
  district: string;
  tehsil?: string | null;
  village_city?: string | null;
  pincode?: string | null;
  address_line1?: string | null;
  notes?: string | null;
  hatch_date?: string | null;
  grower_purchase_date?: string | null;
  pullet_purchase_date?: string | null;
  hen_housed_date?: string | null;
  flock_entry_anchor?: "hatch" | "gpd" | "ppd" | "hhd" | null;
  record_book_start_age_day?: number;
  chicks_received?: number | null;
  transport_mortality?: number;
  birds_placed?: number | null;
  live_birds?: number | null;
  proprietor?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RecordBookWeekFooter {
  ending_flock: number;
  total_mortality: number;
  total_feed_kg: number;
  avg_feed_per_bird_g: number;
  total_egg_numbers: number;
  avg_lay_percent: number;
  hhp_percent: number;
  ecm: number;
  cumulative_mortality?: number;
  total_culls?: number;
  cumulative_culls?: number;
  hhe_percent?: number | null;
  actual_prod_percent?: number | null;
  std_feed_g: number;
  std_bwt_g: number;
  std_prod_percent: number;
}

export interface RecordBookWeekBlock {
  week_no: number;
  label: string;
  phase_id: string;
  day_from: number;
  day_to: number;
  footer: RecordBookWeekFooter;
}

export interface RecordBookDayRow {
  record_date: string;
  age_days: number;
  week_no: number;
  phase_id: string;
  opening_birds: number;
  mortality: number;
  closing_birds: number;
  feed_kg?: number | null;
  feed_g_per_bird?: number | null;
  egg_numbers?: number | null;
  egg_trays?: number | null;
  lay_percent?: number | null;
  record_id?: string | null;
  filled: boolean;
  remarks?: string | null;
  culls_removed?: number | null;
  good_eggs?: number | null;
  broken_eggs?: number | null;
  operations_vaccination?: string | null;
  medication?: string | null;
}

export interface RecordBookResponse {
  farm_id: string;
  farm_name: string;
  unit_id: string;
  shed_name: string;
  farm_type: string;
  hatch_date: string | null;
  grower_purchase_date?: string | null;
  pullet_purchase_date?: string | null;
  hen_housed_date?: string | null;
  flock_entry_anchor?: string | null;
  record_book_start_age_day?: number;
  cycle_days: number;
  cycle_weeks: number;
  chicks_received: number | null;
  transport_mortality: number;
  hen_housed: number;
  proprietor: string | null;
  live_birds: number;
  slice_day_from?: number | null;
  slice_day_to?: number | null;
  days: RecordBookDayRow[];
  weeks: RecordBookWeekBlock[];
}

export type RecordBookQuery = {
  include_days?: boolean;
  include_weeks?: boolean;
  day_from?: number;
  day_to?: number;
};

export interface FarmUnitListResponse {
  items: FarmUnit[];
  total: number;
  max_units: number;
}

export interface MitraFarm {
  id: string;
  name: string;
  contact_phone: string;
  state: string;
  district: string;
  tehsil?: string | null;
  village_city?: string | null;
  pincode?: string | null;
  address_line1?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  sheds: FarmUnit[];
  shed_count: number;
}

export interface MitraFarmListResponse {
  items: MitraFarm[];
  total: number;
  max_units: number;
}

export interface FarmUnitCreateRequest {
  name: string;
  farm_type: FarmUnitType;
  contact_phone: string;
  state: string;
  district: string;
  tehsil?: string | null;
  village_city?: string | null;
  pincode?: string | null;
  address_line1?: string | null;
  notes?: string | null;
  hatch_date?: string | null;
  grower_purchase_date?: string | null;
  pullet_purchase_date?: string | null;
  hen_housed_date?: string | null;
  chicks_received?: number | null;
  transport_mortality?: number | null;
  birds_placed?: number | null;
  proprietor?: string | null;
}

export type FarmCreateRequest = FarmUnitCreateRequest;

export interface ShedCreateRequest {
  farm_type: FarmUnitType;
  hatch_date?: string | null;
  grower_purchase_date?: string | null;
  pullet_purchase_date?: string | null;
  hen_housed_date?: string | null;
  birds_placed?: number | null;
  proprietor?: string | null;
  notes?: string | null;
}

export type FarmUnitUpdateRequest = Partial<
  Omit<FarmUnitCreateRequest, "farm_type" | "name">
>;

export interface MitraDailyRecord {
  id: string;
  unit_id: string;
  record_date: string;
  data: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface MitraDailyRecordListResponse {
  items: MitraDailyRecord[];
  total: number;
  limit: number;
  offset: number;
}

export interface BillingSale {
  id: string;
  unit_id: string;
  invoice_no: string;
  sale_date: string;
  flock_batch_ref?: string | null;
  buyer: string;
  item: string;
  quantity: number | string;
  qty_unit: string;
  rate_inr: number | string;
  amount_inr: number | string;
  pay_mode?: string | null;
  received_inr: number | string;
  balance_inr: number | string;
  remarks?: string | null;
  invoice_kind: string;
  hsn_sac?: string | null;
  buyer_gstin?: string | null;
  place_of_supply_state?: string | null;
  supply_type: string;
  tax_inclusive: boolean;
  taxable_value_inr: number | string;
  gst_rate_pct: number | string;
  cgst_inr: number | string;
  sgst_inr: number | string;
  igst_inr: number | string;
  total_tax_inr: number | string;
  bill_kind?: string | null;
  hamali_inr?: number | string;
  transport_inr?: number | string;
  voided_at?: string | null;
  billing_customer_id?: string | null;
  included_prior_inr?: number | string;
  customer_code?: string | null;
  created_at: string;
  updated_at: string;
}

export interface BillingSaleListResponse {
  items: BillingSale[];
  total: number;
  limit: number;
  offset: number;
}

export interface BillingSaleCreateRequest {
  invoice_no: string;
  sale_date: string;
  flock_batch_ref?: string | null;
  buyer: string;
  item: string;
  quantity: number;
  qty_unit: string;
  rate_inr: number;
  amount_inr?: number | null;
  pay_mode?: string | null;
  received_inr?: number | null;
  balance_inr?: number | null;
  remarks?: string | null;
  invoice_kind?: string | null;
  hsn_sac?: string | null;
  buyer_gstin?: string | null;
  place_of_supply_state?: string | null;
  gst_rate_pct?: number | null;
  tax_inclusive?: boolean;
  bill_kind?: "eggs" | "litter" | "culls" | "gunny" | null;
  rate_unit?: string | null;
  seller_gstin?: string | null;
  hamali_inr?: number;
  transport_inr?: number;
  party_contact_phone?: string | null;
  party_address?: string | null;
  party_email?: string | null;
  billing_customer_id?: string | null;
  include_farm_prior_balance?: boolean;
}

export interface UnitBillingInventory {
  unit_id: string;
  culls_stock: number;
  eggs_available: number;
}

export interface BillingCustomer {
  id: string;
  customer_code: string;
  name: string;
  contact_phone?: string | null;
  address?: string | null;
  email?: string | null;
}

export interface FarmCustomerPriorItem {
  invoice_no: string;
  unit_id: string;
  sale_date: string;
  balance_inr: number | string;
}

export interface FarmCustomerPriorBalance {
  farm_id: string;
  customer_id: string;
  customer_code: string;
  total_inr: number | string;
  items: FarmCustomerPriorItem[];
}

export interface ExpenseItem {
  id: string;
  unit_id: string;
  expense_date: string;
  bill_no?: string | null;
  flock_batch_ref?: string | null;
  supplier: string;
  category: string;
  description: string;
  amount_inr: number | string;
  paid_inr: number | string;
  balance_inr: number | string;
  remarks?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExpenseListResponse {
  items: ExpenseItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface ProfitSummary {
  unit_id: string;
  unit_name: string;
  farm_type: string;
  flock_batch_ref?: string | null;
  income_inr: number | string;
  expenses_inr: number | string;
  profit_inr: number | string;
  units_sold: number | string;
  profit_per_unit_inr?: number | string | null;
  to_receive_inr: number | string;
  to_pay_inr: number | string;
}

export interface HatcheryBatch {
  id: string;
  unit_id: string;
  batch_code: string;
  data: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface FarmTypeOption {
  value: FarmUnitType;
  supports_daily_records: boolean;
}

export interface FarmTypeListResponse {
  items: FarmTypeOption[];
  max_units_per_owner: number;
}

export interface TrashedFarmUnit extends FarmUnit {
  farm_name?: string | null;
  deleted_at: string;
  restore_until: string;
}

export interface FarmUnitTrashListResponse {
  items: TrashedFarmUnit[];
  restore_days: number;
}

export interface TrashedFarm {
  id: string;
  name: string;
  state: string;
  district: string;
  village_city?: string | null;
  deleted_at: string;
  restore_until: string;
}

export interface FarmTrashListResponse {
  items: TrashedFarm[];
  restore_days: number;
}

export interface MitraDashboardFarmCard {
  farm_id: string;
  farm_name: string;
  shed_count: number;
  primary_unit_id?: string | null;
  unit_id?: string | null;
  unit_name?: string | null;
  farm_type?: string | null;
  state?: string | null;
  district?: string | null;
  income_inr?: number | string;
  expenses_inr?: number | string;
  profit_inr?: number | string;
  to_receive_inr?: number | string;
  to_pay_inr?: number | string;
  units_sold?: number | string;
  sale_count?: number;
  expense_count?: number;
}

export interface MitraDashboardShedCard {
  farm_id: string;
  farm_name: string;
  unit_id: string;
  shed_name: string;
  breed: string;
  flock_size: number;
  cumulative_mortality: number;
  current_age_days?: number | null;
  current_production: number;
  hatch_date?: string | null;
  chicks_received?: number | null;
  place?: string | null;
  record_days: number;
}

export interface MitraDashboardRecentSale {
  id: string;
  unit_id: string;
  unit_name: string;
  farm_type: string;
  invoice_no: string;
  sale_date: string;
  buyer: string;
  item: string;
  quantity: number | string;
  qty_unit: string;
  amount_inr: number | string;
  received_inr: number | string;
  balance_inr: number | string;
}

export interface MitraDashboardTotals {
  farm_count: number;
  sale_count: number;
  expense_count: number;
  income_inr: number | string;
  expenses_inr: number | string;
  profit_inr: number | string;
  to_receive_inr: number | string;
  to_pay_inr: number | string;
  units_sold: number | string;
}

export interface MitraDashboardResponse {
  from_date: string | null;
  to_date: string | null;
  totals: MitraDashboardTotals;
  farms: MitraDashboardFarmCard[];
  sheds?: MitraDashboardShedCard[];
  recent_sales: MitraDashboardRecentSale[];
}

export interface UnitBillingSettings {
  unit_id: string;
  is_gst_registered: boolean;
  seller_gstin?: string | null;
  seller_legal_name?: string | null;
  seller_state_code?: string | null;
  default_place_of_supply_state?: string | null;
  invoice_series_prefix?: string | null;
  late_payment_interest_pct_annual: number | string;
  default_gst_rate_pct?: number | string | null;
  created_at: string;
  updated_at: string;
}

export type UnitBillingSettingsUpsert = {
  is_gst_registered?: boolean;
  seller_gstin?: string | null;
  seller_legal_name?: string | null;
  seller_state_code?: string | null;
  default_place_of_supply_state?: string | null;
  invoice_series_prefix?: string | null;
  late_payment_interest_pct_annual?: number;
  default_gst_rate_pct?: number | null;
};

export interface GstRateSlab {
  id: string;
  owner_user_id: string;
  hsn_sac: string;
  label: string;
  gst_rate_pct: number | string;
  effective_from?: string | null;
  is_active: boolean;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export type BillingSaleUpdateRequest = Partial<BillingSaleCreateRequest>;

export type ExpenseUpdateRequest = Partial<{
  expense_date: string;
  supplier: string;
  category: string;
  description: string;
  amount_inr: number;
  bill_no: string | null;
  flock_batch_ref: string | null;
  paid_inr: number | null;
  balance_inr: number | null;
  remarks: string | null;
}>;

export const FARM_TYPE_LABELS: Record<FarmUnitType, string> = {
  layer: "Layer",
  broiler: "Broiler",
  pullet: "Pullet",
  breeder: "Breeder",
  hatchery: "Hatchery",
  kadaknath: "Kadaknath",
  duck_layer: "Duck layer",
  duck_meat: "Duck meat",
  quail: "Quail",
  turkey: "Turkey",
  desi: "Desi",
};

export function moneyNumber(value: number | string | null | undefined) {
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) ? amount : 0;
}

export async function listFarmTypes(): Promise<FarmTypeListResponse> {
  const { data } = await api.get<FarmTypeListResponse>("/mitra/farm-types");
  return data;
}

export async function fetchMitraDashboard(params?: {
  from_date?: string;
  to_date?: string;
  recent_limit?: number;
}): Promise<MitraDashboardResponse> {
  const { data } = await api.get<MitraDashboardResponse>("/mitra/dashboard", { params });
  return data;
}

export async function listMitraFarms(): Promise<MitraFarmListResponse> {
  const { data } = await api.get<MitraFarmListResponse>("/mitra/farms");
  return data;
}

export async function getMitraFarm(farmId: string): Promise<MitraFarm> {
  const { data } = await api.get<MitraFarm>(`/mitra/farms/${farmId}`);
  return data;
}

export async function createMitraFarm(body: FarmCreateRequest): Promise<MitraFarm> {
  const { data } = await api.post<MitraFarm>("/mitra/farms", body);
  return data;
}

export async function deleteMitraFarm(farmId: string): Promise<void> {
  await api.delete(`/mitra/farms/${farmId}`);
}

export async function listTrashedFarms(): Promise<FarmTrashListResponse> {
  const { data } = await api.get<FarmTrashListResponse>("/mitra/farms/trash");
  return data;
}

export async function restoreMitraFarm(farmId: string): Promise<MitraFarm> {
  const { data } = await api.post<MitraFarm>(`/mitra/farms/${farmId}/restore`);
  return data;
}

export async function purgeMitraFarm(farmId: string): Promise<void> {
  await api.delete(`/mitra/farms/${farmId}/purge`);
}

export async function addMitraShed(farmId: string, body: ShedCreateRequest): Promise<FarmUnit> {
  const { data } = await api.post<FarmUnit>(`/mitra/farms/${farmId}/sheds`, body);
  return data;
}

export async function listFarmUnits(): Promise<FarmUnitListResponse> {
  const { data } = await api.get<FarmUnitListResponse>("/mitra/units");
  return data;
}

export async function getFarmUnit(unitId: string): Promise<FarmUnit> {
  const { data } = await api.get<FarmUnit>(`/mitra/units/${unitId}`);
  return data;
}

export async function getRecordBook(
  farmId: string,
  unitId: string,
  query?: RecordBookQuery,
): Promise<RecordBookResponse> {
  const { data } = await api.get<RecordBookResponse>(`/mitra/farms/${farmId}/units/${unitId}/record-book`, {
    params: query,
  });
  return data;
}

export async function getRecordBookByUnit(unitId: string, query?: RecordBookQuery): Promise<RecordBookResponse> {
  const { data } = await api.get<RecordBookResponse>(`/mitra/units/${unitId}/record-book`, { params: query });
  return data;
}

export async function createFarmUnit(body: FarmUnitCreateRequest): Promise<FarmUnit> {
  const { data } = await api.post<FarmUnit>("/mitra/units", body);
  return data;
}

export async function updateFarmUnit(unitId: string, body: FarmUnitUpdateRequest): Promise<FarmUnit> {
  const { data } = await api.patch<FarmUnit>(`/mitra/units/${unitId}`, body);
  return data;
}

export async function deleteFarmUnit(unitId: string): Promise<void> {
  await api.delete(`/mitra/units/${unitId}`);
}

export async function listTrashedFarmUnits(): Promise<FarmUnitTrashListResponse> {
  const { data } = await api.get<FarmUnitTrashListResponse>("/mitra/units/trash");
  return data;
}

export async function restoreFarmUnit(unitId: string): Promise<FarmUnit> {
  const { data } = await api.post<FarmUnit>(`/mitra/units/${unitId}/restore`);
  return data;
}

export async function purgeFarmUnit(unitId: string): Promise<void> {
  await api.delete(`/mitra/units/${unitId}/purge`);
}

export async function listDailyRecords(
  unitId: string,
  params?: { from_date?: string; to_date?: string; limit?: number; offset?: number },
): Promise<MitraDailyRecordListResponse> {
  const { data } = await api.get<MitraDailyRecordListResponse>(`/mitra/units/${unitId}/daily-records`, {
    params,
  });
  return data;
}

/** Fetch every daily row for a unit (API max page size 366). */
export async function listAllDailyRecords(unitId: string): Promise<MitraDailyRecord[]> {
  const items: MitraDailyRecord[] = [];
  let offset = 0;
  const limit = 366;
  for (;;) {
    const page = await listDailyRecords(unitId, { limit, offset });
    items.push(...page.items);
    if (items.length >= page.total || page.items.length === 0) break;
    offset += limit;
  }
  return items;
}

export async function upsertDailyRecord(
  unitId: string,
  body: { record_date: string; data: Record<string, unknown> },
): Promise<MitraDailyRecord> {
  const { data } = await api.put<MitraDailyRecord>(`/mitra/units/${unitId}/daily-records`, body);
  return data;
}

export async function updateDailyRecord(
  unitId: string,
  recordId: string,
  body: { record_date: string; data: Record<string, unknown> },
): Promise<MitraDailyRecord> {
  const { data } = await api.patch<MitraDailyRecord>(
    `/mitra/units/${unitId}/daily-records/${recordId}`,
    body,
  );
  return data;
}

export async function deleteDailyRecord(unitId: string, recordId: string): Promise<void> {
  await api.delete(`/mitra/units/${unitId}/daily-records/${recordId}`);
}

export async function listHatcheryBatches(
  unitId: string,
  params?: { limit?: number; offset?: number },
): Promise<{ items: HatcheryBatch[]; total: number; limit: number; offset: number }> {
  const { data } = await api.get(`/mitra/units/${unitId}/hatchery-batches`, { params });
  return data;
}

export async function createHatcheryBatch(
  unitId: string,
  body: { batch_code?: string; data: Record<string, unknown> },
): Promise<HatcheryBatch> {
  const { data } = await api.post<HatcheryBatch>(`/mitra/units/${unitId}/hatchery-batches`, body);
  return data;
}

export async function updateHatcheryBatch(
  unitId: string,
  batchId: string,
  body: { batch_code?: string; data: Record<string, unknown> },
): Promise<HatcheryBatch> {
  const { data } = await api.patch<HatcheryBatch>(
    `/mitra/units/${unitId}/hatchery-batches/${batchId}`,
    body,
  );
  return data;
}

export async function deleteHatcheryBatch(unitId: string, batchId: string): Promise<void> {
  await api.delete(`/mitra/units/${unitId}/hatchery-batches/${batchId}`);
}

export async function getBillingSettings(unitId: string): Promise<UnitBillingSettings> {
  const { data } = await api.get<UnitBillingSettings>(`/mitra/units/${unitId}/billing-settings`);
  return data;
}

export async function upsertBillingSettings(
  unitId: string,
  body: UnitBillingSettingsUpsert,
): Promise<UnitBillingSettings> {
  const { data } = await api.put<UnitBillingSettings>(`/mitra/units/${unitId}/billing-settings`, body);
  return data;
}

export async function listGstRateSlabs(params?: {
  limit?: number;
  offset?: number;
  active_only?: boolean;
}): Promise<{ items: GstRateSlab[]; total: number; limit: number; offset: number }> {
  const { data } = await api.get("/mitra/gst-rate-slabs", { params });
  return data;
}

export async function createGstRateSlab(body: {
  hsn_sac: string;
  label: string;
  gst_rate_pct: number;
  effective_from?: string | null;
  notes?: string | null;
}): Promise<GstRateSlab> {
  const { data } = await api.post<GstRateSlab>("/mitra/gst-rate-slabs", body);
  return data;
}

export async function updateGstRateSlab(
  slabId: string,
  body: Partial<{
    hsn_sac: string;
    label: string;
    gst_rate_pct: number;
    effective_from: string | null;
    is_active: boolean;
    notes: string | null;
  }>,
): Promise<GstRateSlab> {
  const { data } = await api.patch<GstRateSlab>(`/mitra/gst-rate-slabs/${slabId}`, body);
  return data;
}

export async function deleteGstRateSlab(slabId: string): Promise<void> {
  await api.delete(`/mitra/gst-rate-slabs/${slabId}`);
}

export async function listBillingSales(
  unitId: string,
  params?: { from_date?: string; to_date?: string; limit?: number; offset?: number },
): Promise<BillingSaleListResponse> {
  const { data } = await api.get<BillingSaleListResponse>(`/mitra/units/${unitId}/billing`, { params });
  return data;
}

export async function createBillingSale(
  unitId: string,
  body: BillingSaleCreateRequest,
): Promise<BillingSale> {
  const { data } = await api.post<BillingSale>(`/mitra/units/${unitId}/billing`, body);
  return data;
}

export async function getBillingInventory(unitId: string): Promise<UnitBillingInventory> {
  const { data } = await api.get<UnitBillingInventory>(`/mitra/units/${unitId}/billing-inventory`);
  return data;
}

export async function listBillingCustomers(params?: {
  q?: string;
  limit?: number;
}): Promise<{ items: BillingCustomer[]; total: number }> {
  const { data } = await api.get<{ items: BillingCustomer[]; total: number }>("/mitra/billing-customers", {
    params,
  });
  return data;
}

export async function fetchFarmCustomerPriorBalance(
  farmId: string,
  customerId: string,
): Promise<FarmCustomerPriorBalance> {
  const { data } = await api.get<FarmCustomerPriorBalance>(
    `/mitra/farms/${farmId}/billing-customer-prior`,
    { params: { customer_id: customerId } },
  );
  return data;
}

export async function createBillingCustomer(body: {
  name: string;
  contact_phone?: string | null;
  address?: string | null;
  email?: string | null;
}): Promise<BillingCustomer> {
  const { data } = await api.post<BillingCustomer>("/mitra/billing-customers", body);
  return data;
}

export async function updateBillingSale(
  unitId: string,
  saleId: string,
  body: BillingSaleUpdateRequest,
): Promise<BillingSale> {
  const { data } = await api.patch<BillingSale>(`/mitra/units/${unitId}/billing/${saleId}`, body);
  return data;
}

export async function deleteBillingSale(unitId: string, saleId: string): Promise<void> {
  await api.delete(`/mitra/units/${unitId}/billing/${saleId}`);
}

export async function voidBillingInvoice(
  unitId: string,
  invoiceNo: string,
): Promise<BillingSaleListResponse> {
  const { data } = await api.post<BillingSaleListResponse>(`/mitra/units/${unitId}/billing/void`, {
    invoice_no: invoiceNo,
  });
  return data;
}

export async function listExpenses(
  unitId: string,
  params?: { from_date?: string; to_date?: string; limit?: number; offset?: number },
): Promise<ExpenseListResponse> {
  const { data } = await api.get<ExpenseListResponse>(`/mitra/units/${unitId}/expenses`, { params });
  return data;
}

export async function createExpense(
  unitId: string,
  body: {
    expense_date: string;
    supplier: string;
    category: string;
    description: string;
    amount_inr: number;
    bill_no?: string | null;
    flock_batch_ref?: string | null;
    paid_inr?: number | null;
    balance_inr?: number | null;
    remarks?: string | null;
  },
): Promise<ExpenseItem> {
  const { data } = await api.post<ExpenseItem>(`/mitra/units/${unitId}/expenses`, body);
  return data;
}

export async function updateExpense(
  unitId: string,
  expenseId: string,
  body: ExpenseUpdateRequest,
): Promise<ExpenseItem> {
  const { data } = await api.patch<ExpenseItem>(`/mitra/units/${unitId}/expenses/${expenseId}`, body);
  return data;
}

export async function deleteExpense(unitId: string, expenseId: string): Promise<void> {
  await api.delete(`/mitra/units/${unitId}/expenses/${expenseId}`);
}

export async function fetchProfitSummary(
  unitId: string,
  flock_batch_ref?: string,
): Promise<ProfitSummary> {
  const { data } = await api.get<ProfitSummary>(`/mitra/units/${unitId}/profit-summary`, {
    params: flock_batch_ref ? { flock_batch_ref } : undefined,
  });
  return data;
}

export async function exportFarmUnit(
  unitId: string,
  opts?: { format?: "csv" | "json"; include_daily?: boolean },
): Promise<Blob> {
  const { data } = await api.get(`/mitra/units/${unitId}/export`, {
    params: {
      format: opts?.format ?? "csv",
      include_daily: opts?.include_daily ?? true,
    },
    responseType: "blob",
  });
  return data as Blob;
}
