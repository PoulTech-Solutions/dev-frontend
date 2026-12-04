/** Layer shed registration — one milestone date + birds (mirrors backend flock_setup). */

export type FlockMilestoneKey = "hatch_date" | "grower_purchase_date" | "pullet_purchase_date" | "hen_housed_date";

export type LayerFlockFormState = {
  birds: string;
  hatch_date: string;
  grower_purchase_date: string;
  pullet_purchase_date: string;
  hen_housed_date: string;
};

export const EMPTY_LAYER_FLOCK_FORM: LayerFlockFormState = {
  birds: "",
  hatch_date: "",
  grower_purchase_date: "",
  pullet_purchase_date: "",
  hen_housed_date: "",
};

const MILESTONE_KEYS: FlockMilestoneKey[] = [
  "hatch_date",
  "grower_purchase_date",
  "pullet_purchase_date",
  "hen_housed_date",
];

export const RECORD_BOOK_START_AGE: Record<Exclude<FlockMilestoneKey, never>, number> = {
  hatch_date: 1,
  grower_purchase_date: 85,
  pullet_purchase_date: 106,
  hen_housed_date: 127,
};

export function activeMilestoneKey(form: LayerFlockFormState): FlockMilestoneKey | null {
  const filled = MILESTONE_KEYS.filter((k) => form[k].trim().length > 0);
  if (filled.length !== 1) return null;
  return filled[0]!;
}

export function setExclusiveMilestone(
  form: LayerFlockFormState,
  key: FlockMilestoneKey,
  iso: string,
): LayerFlockFormState {
  const next = { ...EMPTY_LAYER_FLOCK_FORM, birds: form.birds };
  next[key] = iso;
  return next;
}

export function validateLayerFlockForm(form: LayerFlockFormState): string | null {
  const birds = Number.parseInt(form.birds.trim(), 10);
  if (!Number.isFinite(birds) || birds < 1) {
    return "Enter number of birds (at least 1).";
  }
  const filled = MILESTONE_KEYS.filter((k) => form[k].trim().length > 0);
  if (filled.length === 0) {
    return "Enter exactly one date: hatch, GPD, PPD, or HHD.";
  }
  if (filled.length > 1) {
    return "Only one date is allowed — clear the others or pick a single field.";
  }
  const iso = form[filled[0]!]!.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return "Enter a full date like 2026/11/20.";
  }
  return null;
}

export function layerFlockPayloadFromForm(form: LayerFlockFormState): {
  birds_placed: number;
  hatch_date?: string;
  grower_purchase_date?: string;
  pullet_purchase_date?: string;
  hen_housed_date?: string;
} {
  const birds_placed = Number.parseInt(form.birds.trim(), 10);
  const key = activeMilestoneKey(form);
  if (!key) {
    throw new Error("invalid flock form");
  }
  const value = form[key].trim();
  return {
    birds_placed,
    ...(key === "hatch_date" ? { hatch_date: value } : {}),
    ...(key === "grower_purchase_date" ? { grower_purchase_date: value } : {}),
    ...(key === "pullet_purchase_date" ? { pullet_purchase_date: value } : {}),
    ...(key === "hen_housed_date" ? { hen_housed_date: value } : {}),
  };
}

/** First flock age day visible in the record book UI (1 = hatch, 85 = GPD, …). */
export function minRecordBookAgeDay(source: {
  record_book_start_age_day?: number | null;
  flock_entry_anchor?: string | null;
} | null | undefined): number {
  if (!source) return 1;
  return recordBookStartAgeDay(source);
}

export function recordBookStartAgeDay(unit: {
  record_book_start_age_day?: number | null;
  flock_entry_anchor?: string | null;
}): number {
  if (unit.record_book_start_age_day != null && unit.record_book_start_age_day > 0) {
    return unit.record_book_start_age_day;
  }
  switch (unit.flock_entry_anchor) {
    case "gpd":
      return 85;
    case "ppd":
      return 106;
    case "hhd":
      return 127;
    default:
      return 1;
  }
}