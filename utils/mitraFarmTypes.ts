import type { FarmUnitType } from "../services/mitraService";

export type FarmTypeOption = {
  value: FarmUnitType;
  supportsDailyRecords: boolean;
  maxCycleDays?: number;
  /** When false, chip is visible but not choosable (e.g. Add farm rollout). */
  selectable?: boolean;
};

/** Only this type can be selected on Add farm until multi-type rollout (v1). */
export const ADD_FARM_ENABLED_FARM_TYPE: FarmUnitType = "layer";

export function withAddFarmTypeAvailability(options: FarmTypeOption[]): FarmTypeOption[] {
  return options.map((opt) => ({
    ...opt,
    selectable: opt.value === ADD_FARM_ENABLED_FARM_TYPE,
  }));
}

/** Fallback when API is unreachable; keep in sync with backend `FarmUnitType`. */
export const FALLBACK_FARM_TYPE_OPTIONS: FarmTypeOption[] = [
  { value: "layer", supportsDailyRecords: true },
  { value: "broiler", supportsDailyRecords: true },
  { value: "pullet", supportsDailyRecords: true },
  { value: "breeder", supportsDailyRecords: true },
  { value: "hatchery", supportsDailyRecords: false },
  { value: "kadaknath", supportsDailyRecords: true },
  { value: "duck_layer", supportsDailyRecords: true },
  { value: "duck_meat", supportsDailyRecords: true },
  { value: "quail", supportsDailyRecords: true },
  { value: "turkey", supportsDailyRecords: true },
  { value: "desi", supportsDailyRecords: true },
];

export const FALLBACK_MAX_FARM_UNITS = 10;

/** i18n key for the enum value label (see `utils/i18n.tsx` — `layer`, `broiler`, …). */
export function farmTypeLabelKey(value: FarmUnitType): string {
  return value;
}

export type BirdsPlacedField = {
  show: boolean;
  labelKey: string;
  hintKey?: string;
};

/** Registration field copy changes by farm / shed type. */
export function birdsPlacedFieldForType(farmType: FarmUnitType): BirdsPlacedField {
  if (farmType === "hatchery") {
    return {
      show: true,
      labelKey: "Hatchery setting capacity (optional)",
      hintKey: "Typical max eggs set per cycle — you can add batches later.",
    };
  }
  if (farmType === "layer" || farmType === "duck_layer" || farmType === "quail") {
    return { show: true, labelKey: "Hens / birds placed (optional)", hintKey: "Opening flock size for layer records." };
  }
  if (farmType === "pullet") {
    return { show: true, labelKey: "Pullets placed (optional)", hintKey: "Bird count at start of rearing." };
  }
  if (farmType === "breeder") {
    return { show: true, labelKey: "Breeder birds placed (optional)", hintKey: "Opening breeder flock size." };
  }
  return {
    show: true,
    labelKey: "Chicks / birds placed (optional)",
    hintKey: "Opening placement for broiler-like flocks.",
  };
}

export function recordBookSubtitleKey(farmType: FarmUnitType): string {
  return farmType === "hatchery" ? "Manage hatchery batches" : "Open record book";
}