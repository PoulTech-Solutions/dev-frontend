export type BillBookKind = "eggs" | "litter" | "culls" | "gunny";

export type BillBookCategory = {
  id: BillBookKind;
  label: string;
  rateUnits: string[];
  qtyUnits: string[];
  defaultRateUnit: string;
  defaultQtyUnit: string;
  itemLabel: string;
};

export const BILL_BOOK_CATEGORIES: BillBookCategory[] = [
  {
    id: "eggs",
    label: "Eggs",
    rateUnits: ["Per egg", "Per tray", "Per 100 eggs"],
    qtyUnits: ["Tray", "Eggs", "Box (10 tray)"],
    defaultRateUnit: "Per tray",
    defaultQtyUnit: "Tray",
    itemLabel: "Eggs",
  },
  {
    id: "litter",
    label: "Litter",
    rateUnits: ["Per sq.ft", "Brass tally", "Per bag", "Line"],
    qtyUnits: ["Sq. feet", "Brass tally", "Bag", "Line"],
    defaultRateUnit: "Per bag",
    defaultQtyUnit: "Bag",
    itemLabel: "Litter",
  },
  {
    id: "culls",
    label: "Culls",
    rateUnits: ["Per bird", "Per kg"],
    qtyUnits: ["Birds", "Kg"],
    defaultRateUnit: "Per bird",
    defaultQtyUnit: "Birds",
    itemLabel: "Culls",
  },
  {
    id: "gunny",
    label: "Gunny bag",
    rateUnits: ["Per bag", "Per kg"],
    qtyUnits: ["Bags", "Kg"],
    defaultRateUnit: "Per bag",
    defaultQtyUnit: "Bags",
    itemLabel: "Gunny bag",
  },
];

export function billCategory(kind: BillBookKind): BillBookCategory {
  return BILL_BOOK_CATEGORIES.find((item) => item.id === kind) ?? BILL_BOOK_CATEGORIES[0]!;
}

/** Eggs per tray — used to convert between egg / tray / box rate & qty units. */
export const EGGS_PER_TRAY = 100;
export const TRAYS_PER_BOX = 10;

const EGG_QTY_IN_EGGS: Record<string, number> = {
  Eggs: 1,
  Tray: EGGS_PER_TRAY,
  "Box (10 tray)": EGGS_PER_TRAY * TRAYS_PER_BOX,
};

const EGG_RATE_IN_EGGS: Record<string, number> = {
  "Per egg": 1,
  "Per tray": EGGS_PER_TRAY,
  "Per 100 eggs": 100,
};

/**
 * Payable amount for one bill line.
 * For eggs: converts between Per egg / Per tray / Per 100 eggs and Tray / Eggs / Box.
 * Example: ₹5 per egg × 1 tray (100 eggs) = ₹500.
 */
export function billPayableAmount(input: {
  kind: BillBookKind;
  quantity: number;
  rate: number;
  rateUnit: string;
  qtyUnit: string;
}): number {
  const qty = Number(input.quantity);
  const rate = Number(input.rate);
  if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(rate) || rate <= 0) return 0;

  if (input.kind !== "eggs") return qty * rate;

  const eggsInQty = EGG_QTY_IN_EGGS[input.qtyUnit] ?? 1;
  const eggsInRate = EGG_RATE_IN_EGGS[input.rateUnit] ?? 1;
  return qty * rate * (eggsInQty / eggsInRate);
}

/** Effective price for one selected qty unit (so invoice line qty × unitPrice = payable). */
export function billEffectiveUnitPrice(input: {
  kind: BillBookKind;
  rate: number;
  rateUnit: string;
  qtyUnit: string;
}): number {
  const rate = Number(input.rate);
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  if (input.kind !== "eggs") return rate;

  const eggsInQty = EGG_QTY_IN_EGGS[input.qtyUnit] ?? 1;
  const eggsInRate = EGG_RATE_IN_EGGS[input.rateUnit] ?? 1;
  return rate * (eggsInQty / eggsInRate);
}
