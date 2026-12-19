import { api } from "./api";

/** Decimal fields arrive as strings from the API (e.g. "23.8990"). */
type Money = string;

/** Raw material: quantity in kg. Medicine: quantity in gm. Rate is Rs per kg. */
export interface SheetLineInput {
  name: string;
  quantity: number;
  rate_inr: number;
}

export interface SheetLine {
  name: string;
  quantity: Money;
  rate_inr: Money;
  value_inr: Money;
}

export interface FeedFormula {
  id: string;
  unit_id: string;
  effective_from: string;
  name: string | null;
  raw_materials: SheetLine[];
  medicines: SheetLine[];
  raw_kg: Money; // A
  medicine_kg: Money; // B
  raw_value_inr: Money; // C
  medicine_value_inr: Money; // D
  total_kg: Money; // A + B
  total_value_inr: Money; // C + D
  rate_per_kg_inr: Money; // (C + D) / (A + B)
  created_at: string;
  updated_at: string;
}

export interface FeedFormulaWrite {
  effective_from: string;
  name?: string | null;
  raw_materials: SheetLineInput[];
  medicines: SheetLineInput[];
}

export interface FeedCostResponse {
  unit_id: string;
  unit_name: string;
  from_date: string;
  to_date: string;
  formula_id: string | null;
  formula_effective_from: string | null;
  feed_rate_per_kg_inr: Money | null;
  feed_kg: Money;
  feed_cost_inr: Money;
  days_with_feed: number;
  days_without_formula: number;
}

export async function listFeedFormulas(unitId: string): Promise<FeedFormula[]> {
  const { data } = await api.get<{ items: FeedFormula[]; total: number }>(`/mitra/units/${unitId}/feed-formulas`);
  return data.items;
}

export async function createFeedFormula(unitId: string, body: FeedFormulaWrite): Promise<FeedFormula> {
  const { data } = await api.post<FeedFormula>(`/mitra/units/${unitId}/feed-formulas`, body);
  return data;
}

export async function updateFeedFormula(
  unitId: string,
  formulaId: string,
  body: Partial<FeedFormulaWrite>,
): Promise<FeedFormula> {
  const { data } = await api.patch<FeedFormula>(`/mitra/units/${unitId}/feed-formulas/${formulaId}`, body);
  return data;
}

export async function deleteFeedFormula(unitId: string, formulaId: string): Promise<void> {
  await api.delete(`/mitra/units/${unitId}/feed-formulas/${formulaId}`);
}

export async function fetchUnitFeedCost(unitId: string, fromDate: string, toDate?: string): Promise<FeedCostResponse> {
  const { data } = await api.get<FeedCostResponse>(`/mitra/units/${unitId}/feed-cost`, {
    params: { from_date: fromDate, to_date: toDate ?? fromDate },
  });
  return data;
}
