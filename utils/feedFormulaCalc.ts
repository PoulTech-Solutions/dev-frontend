/**
 * Feed formulation sheet maths (live preview; the server recomputes on save).
 *
 *   Raw material value (Rs) = quantity (kg) x rate (Rs/kg)
 *   Medicine value (Rs)     = quantity (gm) / 1000 x rate (Rs/kg)
 *
 *   A = raw kg      C = raw value
 *   B = medicine kg D = medicine value
 *   Total kg = A + B,  Total payment = C + D
 *   Feed cost per kg = (C + D) / (A + B)
 *   Daily feed investment = feed cost per kg x the day's feed (kg)
 */

export interface SheetRow {
  key: string;
  name: string;
  quantity: string;
  rate: string;
  /** Standard sheet material: the name cannot be edited or removed. */
  fixed?: boolean;
}

/** The raw materials printed on the sheet, each with older spellings that map onto it. */
export const FIXED_RAW_MATERIALS: { name: string; aliases?: string[] }[] = [
  { name: "Maize" },
  { name: "Rice", aliases: ["broken rice"] },
  { name: "DORB" },
  { name: "Soya", aliases: ["soya doc"] },
  { name: "GNE" },
  { name: "Rapeseed", aliases: ["rapeseed doc"] },
  { name: "DDGS" },
  { name: "Fish", aliases: ["fish meal"] },
  { name: "Sunflower", aliases: ["sunflower doc"] },
  { name: "LSP" },
  { name: "Marble" },
  { name: "DCP / MCP", aliases: ["dcp/mcp", "dcp", "mcp"] },
  { name: "Salt" },
  { name: "Soda" },
  { name: "Lysine" },
];

export function parseAmount(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const n = typeof value === "number" ? value : Number(String(value).replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function round(value: number, places: number): number {
  const f = 10 ** places;
  return Math.round((value + Number.EPSILON) * f) / f;
}

/** Value of one row. Medicines enter grams, so quantity is divided by 1000. */
export function rowValue(row: Pick<SheetRow, "quantity" | "rate">, grams = false): number {
  const qty = round(parseAmount(row.quantity), 3);
  const kg = grams ? qty / 1000 : qty;
  return round(kg * round(parseAmount(row.rate), 2), 2);
}

export interface FormulaTotals {
  rawKg: number; // A
  medicineKg: number; // B
  rawValue: number; // C
  medicineValue: number; // D
  totalKg: number; // A + B
  totalValue: number; // C + D
  ratePerKg: number; // (C + D) / (A + B)
  rawLines: number;
}

export function formulaTotals(raw: SheetRow[], medicines: SheetRow[]): FormulaTotals {
  let rawKg = 0;
  let rawValue = 0;
  let rawLines = 0;
  for (const row of raw) {
    const qty = round(parseAmount(row.quantity), 3);
    if (qty <= 0) continue;
    rawLines += 1;
    rawKg += qty;
    rawValue += rowValue(row);
  }
  let medGrams = 0;
  let medicineValue = 0;
  for (const row of medicines) {
    const qty = round(parseAmount(row.quantity), 3);
    if (qty <= 0) continue;
    medGrams += qty;
    medicineValue += rowValue(row, true);
  }
  rawKg = round(rawKg, 3);
  rawValue = round(rawValue, 2);
  const medicineKg = round(medGrams / 1000, 3);
  medicineValue = round(medicineValue, 2);
  const totalKg = round(rawKg + medicineKg, 3);
  const totalValue = round(rawValue + medicineValue, 2);
  return {
    rawKg,
    medicineKg,
    rawValue,
    medicineValue,
    totalKg,
    totalValue,
    ratePerKg: totalKg > 0 ? round(totalValue / totalKg, 4) : 0,
    rawLines,
  };
}

/** Rows to send: only lines with a quantity and a name. */
export function payloadLines(rows: SheetRow[]) {
  return rows
    .filter((row) => parseAmount(row.quantity) > 0 && row.name.trim())
    .map((row) => ({
      name: row.name.trim(),
      quantity: round(parseAmount(row.quantity), 3),
      rate_inr: round(parseAmount(row.rate), 2),
    }));
}

/** Rows that have a quantity but no name (would be dropped on save). */
export function unnamedRows(rows: SheetRow[]): number {
  return rows.filter((row) => parseAmount(row.quantity) > 0 && !row.name.trim()).length;
}

export function formatInr(value: number | string | null | undefined, places = 2): string {
  const n = typeof value === "number" ? value : Number(value ?? 0);
  return `₹${(Number.isFinite(n) ? n : 0).toLocaleString("en-IN", {
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  })}`;
}

export function formatNum(value: number | string | null | undefined, maxPlaces = 3): string {
  const n = typeof value === "number" ? value : Number(value ?? 0);
  return (Number.isFinite(n) ? n : 0).toLocaleString("en-IN", { maximumFractionDigits: maxPlaces });
}
