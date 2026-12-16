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

/** Eggs per tray. One box is 10 trays. */
export const EGGS_PER_TRAY = 30;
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

const MATCHED_QTY: Record<Exclude<BillBookKind, "eggs">, Record<string, string>> = {
  litter: {
    "Per sq.ft": "Sq. feet",
    "Brass tally": "Brass tally",
    "Per bag": "Bag",
    Line: "Line",
  },
  culls: {
    "Per bird": "Birds",
    "Per kg": "Kg",
  },
  gunny: {
    "Per bag": "Bags",
    "Per kg": "Kg",
  },
};

/** Quantity chips that stay available for the selected rate. */
export function allowedQtyUnits(kind: BillBookKind, rateUnit: string): string[] {
  if (kind === "eggs") return ["Tray", "Eggs", "Box (10 tray)"];
  const match = MATCHED_QTY[kind][rateUnit];
  return match ? [match] : billCategory(kind).qtyUnits;
}

export function billUnitKey(label: string): string {
  const key = label.trim().toLowerCase();
  if (key === "per egg") return "per_egg";
  if (key === "per tray") return "per_tray";
  if (key === "per 100 eggs") return "per_100_eggs";
  if (key === "box (10 tray)") return "box";
  if (key === "sq. feet") return "sq_feet";
  if (key === "brass tally") return "brass";
  if (key === "per sq.ft") return "per_sqft";
  if (key === "per bag") return "per_bag";
  if (key === "per bird") return "per_bird";
  if (key === "per kg") return "per_kg";
  if (key === "birds") return "birds";
  if (key === "bags") return "bags";
  return key.replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24);
}

/**
 * Payable amount for one bill line.
 * Eggs: rate × eggs in the quantity ÷ eggs covered by the rate.
 * Litter, culls, and gunny: rate × quantity, and only when the units match.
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
  if (!allowedQtyUnits(input.kind, input.rateUnit).includes(input.qtyUnit)) return 0;

  if (input.kind !== "eggs") return qty * rate;

  const eggsInQty = EGG_QTY_IN_EGGS[input.qtyUnit] ?? 1;
  const eggsInRate = EGG_RATE_IN_EGGS[input.rateUnit] ?? 1;
  return qty * rate * (eggsInQty / eggsInRate);
}

/** Effective price for one selected qty unit (so invoice line qty × unitPrice = payable). */
export function stockUnitsInQty(kind: BillBookKind, quantity: number, qtyUnit: string): number {
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) return 0;
  if (kind === "eggs") return qty * (EGG_QTY_IN_EGGS[qtyUnit] ?? 1);
  if (kind === "culls") return Math.floor(qty);
  return 0;
}

/** Max bill quantity in the selected qty unit for sellable stock (eggs / culls only). */
export function maxBillQuantity(input: {
  kind: BillBookKind;
  qtyUnit: string;
  eggsAvailable: number;
  cullsStock: number;
}): number | null {
  if (input.kind === "eggs") {
    const per = EGG_QTY_IN_EGGS[input.qtyUnit] ?? 1;
    if (input.eggsAvailable <= 0) return 0;
    return Math.floor(input.eggsAvailable / per);
  }
  if (input.kind === "culls") {
    return input.cullsStock;
  }
  return null;
}

export function billEffectiveUnitPrice(input: {
  kind: BillBookKind;
  rate: number;
  rateUnit: string;
  qtyUnit: string;
}): number {
  const rate = Number(input.rate);
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  if (!allowedQtyUnits(input.kind, input.rateUnit).includes(input.qtyUnit)) return 0;
  if (input.kind !== "eggs") return rate;

  const eggsInQty = EGG_QTY_IN_EGGS[input.qtyUnit] ?? 1;
  const eggsInRate = EGG_RATE_IN_EGGS[input.rateUnit] ?? 1;
  return rate * (eggsInQty / eggsInRate);
}
