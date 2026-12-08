import { formatNumber } from "./farmRecordCalc";
import { GROWING_COLUMNS, LAYING_COLUMNS, type SheetColumn, displayCell } from "./farmRecordSheet";
import type { LayerPeriod, ShedDailyRecord } from "./farmRecordTypes";
import type { FarmUnitType } from "../services/mitraService";
import { FARM_TYPE_LABELS } from "../services/mitraService";

export type DailyRecordProfile = "layer_like" | "broiler_like" | "pullet" | "breeder" | "hatchery";

export type TypeFieldKind = "int" | "decimal" | "text";

export interface MitraTypeFieldDef {
  key: string;
  label: string;
  kind: TypeFieldKind;
  layerLayingOnly?: boolean;
  layerGrowingOnly?: boolean;
}

const LAYER_EXTRA: MitraTypeFieldDef[] = [
  { key: "culls_removed", label: "Culls", kind: "int" },
  { key: "good_eggs", label: "Good eggs", kind: "int", layerLayingOnly: true },
  { key: "broken_eggs", label: "Breakage", kind: "int", layerLayingOnly: true },
  { key: "egg_weight_g", label: "Egg weight (g)", kind: "decimal", layerLayingOnly: true },
];

const BROILER_EXTRA: MitraTypeFieldDef[] = [
  { key: "birds_lifted", label: "Birds lifted", kind: "int" },
  { key: "kg_lifted", label: "Kg lifted", kind: "decimal" },
  { key: "avg_weight_kg", label: "Avg weight (kg)", kind: "decimal" },
  { key: "fcr", label: "FCR", kind: "decimal" },
  { key: "cum_mortality_pct", label: "Cum mortality %", kind: "decimal" },
];

const PULLET_EXTRA: MitraTypeFieldDef[] = [
  { key: "culls_removed", label: "Culls removed", kind: "int" },
  { key: "sold_or_moved", label: "Sold or moved", kind: "int" },
  { key: "uniformity_pct", label: "Uniformity %", kind: "decimal" },
  { key: "std_feed_g", label: "Std feed (g)", kind: "decimal" },
];

const BREEDER_EXTRA: MitraTypeFieldDef[] = [
  { key: "hens", label: "Hens", kind: "int" },
  { key: "cocks", label: "Cocks", kind: "int" },
  { key: "hen_mortality", label: "Hen mortality", kind: "int" },
  { key: "cock_mortality", label: "Cock mortality", kind: "int" },
  { key: "total_eggs", label: "Total eggs", kind: "int" },
  { key: "hatching_eggs", label: "Hatching eggs", kind: "int" },
  { key: "rejects", label: "Rejects", kind: "int" },
  { key: "hatching_egg_pct", label: "Hatching egg %", kind: "decimal" },
  { key: "feed_hens_kg", label: "Feed hens (kg)", kind: "decimal" },
  { key: "feed_cocks_kg", label: "Feed cocks (kg)", kind: "decimal" },
];

export function resolveDailyProfile(farmType: FarmUnitType | string | undefined): DailyRecordProfile {
  switch (farmType) {
    case "broiler":
    case "kadaknath":
    case "duck_meat":
    case "turkey":
    case "desi":
      return "broiler_like";
    case "pullet":
      return "pullet";
    case "breeder":
      return "breeder";
    case "hatchery":
      return "hatchery";
    case "layer":
    case "duck_layer":
    case "quail":
    default:
      return "layer_like";
  }
}

export function usesLayerPhaseSheets(profile: DailyRecordProfile): boolean {
  return profile === "layer_like";
}

export function farmTypeRecordLabel(farmType: FarmUnitType | string | undefined): string {
  if (!farmType) return FARM_TYPE_LABELS.layer;
  return FARM_TYPE_LABELS[farmType as FarmUnitType] ?? String(farmType);
}

function fieldsForProfile(profile: DailyRecordProfile): MitraTypeFieldDef[] {
  switch (profile) {
    case "broiler_like":
      return BROILER_EXTRA;
    case "pullet":
      return [...BROILER_EXTRA, ...PULLET_EXTRA];
    case "breeder":
      return BREEDER_EXTRA;
    case "layer_like":
      return LAYER_EXTRA;
    default:
      return [];
  }
}

export function formTypeFields(
  profile: DailyRecordProfile,
  period: LayerPeriod,
): MitraTypeFieldDef[] {
  return fieldsForProfile(profile).filter((field) => {
    if (profile === "layer_like" && field.layerLayingOnly && period !== "laying") return false;
    if (profile === "layer_like" && field.layerGrowingOnly && period !== "growing") return false;
    return true;
  });
}

const BROILER_GRID: SheetColumn[] = [
  { key: "date", label: "Date", width: 88, align: "left" },
  { key: "day", label: "Days", width: 48, align: "center" },
  { key: "flock", label: "Opening birds", width: 72, align: "right" },
  { key: "mort", label: "Mortality", width: 64, align: "right" },
  { key: "feed", label: "Feed(kg)", width: 64, align: "right" },
  { key: "fpb", label: "Feed/bird(gm)", width: 80, align: "right" },
  { key: "type:birds_lifted", label: "Birds lifted", width: 72, align: "right" },
  { key: "type:kg_lifted", label: "Kg lifted", width: 64, align: "right" },
  { key: "type:fcr", label: "FCR", width: 52, align: "right" },
  { key: "remark", label: "Remark", width: 120, align: "left" },
];

const BREEDER_GRID: SheetColumn[] = [
  { key: "date", label: "Date", width: 88, align: "left" },
  { key: "day", label: "Days", width: 48, align: "center" },
  { key: "type:hens", label: "Hens", width: 56, align: "right" },
  { key: "type:cocks", label: "Cocks", width: 56, align: "right" },
  { key: "type:total_eggs", label: "Total eggs", width: 72, align: "right" },
  { key: "type:hatching_eggs", label: "Hatching eggs", width: 80, align: "right" },
  { key: "feed", label: "Feed(kg)", width: 64, align: "right" },
  { key: "remark", label: "Remark", width: 120, align: "left" },
];

function layerGrowingColumns(): SheetColumn[] {
  const base = [...GROWING_COLUMNS];
  const mortIdx = base.findIndex((c) => c.key === "mort");
  const cullsCol: SheetColumn = { key: "type:culls_removed", label: "Culls", width: 56, align: "right" };
  if (mortIdx >= 0) {
    base.splice(mortIdx + 1, 0, cullsCol);
  } else {
    base.push(cullsCol);
  }
  return base;
}

function layerLayingColumns(): SheetColumn[] {
  return [...LAYING_COLUMNS];
}

function pulletGridColumns(): SheetColumn[] {
  const cols = [...BROILER_GRID];
  const fcrIdx = cols.findIndex((c) => c.key === "type:fcr");
  const extras: SheetColumn[] = [
    { key: "type:culls_removed", label: "Culls", width: 56, align: "right" },
    { key: "type:sold_or_moved", label: "Sold/moved", width: 72, align: "right" },
    { key: "type:uniformity_pct", label: "Uniform %", width: 72, align: "right" },
  ];
  cols.splice(fcrIdx + 1, 0, ...extras);
  return cols;
}

export function sheetColumnsForProfile(
  profile: DailyRecordProfile,
  sheet: "growing" | "laying",
): SheetColumn[] {
  switch (profile) {
    case "broiler_like":
      return BROILER_GRID;
    case "pullet":
      return pulletGridColumns();
    case "breeder":
      return BREEDER_GRID;
    case "layer_like":
      return sheet === "laying" ? layerLayingColumns() : layerGrowingColumns();
    default:
      return GROWING_COLUMNS;
  }
}

function numFromUnknown(value: unknown): number | undefined {
  if (value == null || value === "") return undefined;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : undefined;
}

export function readTypeFieldsFromMitraData(
  data: Record<string, unknown>,
  profile: DailyRecordProfile,
): Record<string, number | string> {
  const out: Record<string, number | string> = {};
  for (const field of fieldsForProfile(profile)) {
    const raw = data[field.key];
    if (raw == null || raw === "") continue;
    if (field.kind === "text") {
      out[field.key] = String(raw).trim();
    } else {
      const n = numFromUnknown(raw);
      if (n != null) out[field.key] = n;
    }
  }
  return out;
}

export function mergeTypeFieldsIntoMitraPayload(
  payload: Record<string, unknown>,
  typeData: Record<string, number | string> | undefined,
  profile: DailyRecordProfile,
): Record<string, unknown> {
  if (!typeData) return payload;
  const allowed = new Set(fieldsForProfile(profile).map((f) => f.key));
  for (const [key, value] of Object.entries(typeData)) {
    if (!allowed.has(key)) continue;
    if (value === "" || value == null) continue;
    const def = fieldsForProfile(profile).find((f) => f.key === key);
    if (!def) continue;
    if (def.kind === "text") {
      payload[key] = String(value).trim();
    } else {
      const n = numFromUnknown(value);
      if (n != null) payload[key] = n;
    }
  }
  return payload;
}

export function profileDisplayCell(record: ShedDailyRecord, colKey: string, henHoused = 0): string {
  if (record.filled === false && colKey !== "date" && colKey !== "day" && colKey !== "flock") return "—";
  if (colKey === "hhe") {
    const good = Number(record.typeData?.good_eggs ?? 0) || 0;
    const broken = Number(record.typeData?.broken_eggs ?? 0) || 0;
    const eggs = good + broken || record.eggNumbers || 0;
    if (!henHoused || eggs <= 0) return "—";
    return formatNumber((eggs / henHoused) * 100, 2);
  }
  if (colKey === "trays") {
    const good = Number(record.typeData?.good_eggs ?? NaN);
    if (Number.isFinite(good)) {
      const broken = Number(record.typeData?.broken_eggs ?? 0) || 0;
      return formatNumber((good + broken) / 30, 2);
    }
  }
  if (colKey === "pct") {
    const good = Number(record.typeData?.good_eggs ?? NaN);
    if (Number.isFinite(good) && record.flockSize > 0) {
      const broken = Number(record.typeData?.broken_eggs ?? 0) || 0;
      return formatNumber(((good + broken) / record.flockSize) * 100, 2);
    }
  }
  if (colKey.startsWith("type:")) {
    const apiKey = colKey.slice(5);
    const raw = record.typeData?.[apiKey];
    if (raw == null || raw === "") return "—";
    if (typeof raw === "number") return formatNumber(raw, Number.isInteger(raw) ? 0 : 2);
    return String(raw);
  }
  return displayCell(record, colKey as Parameters<typeof displayCell>[1]);
}

export const HATCHERY_BATCH_FIELDS: {
  key: string;
  label: string;
  kind: TypeFieldKind | "date";
  required?: boolean;
}[] = [
  { key: "batch_code", label: "Batch code", kind: "text", required: true },
  { key: "source_farm", label: "Source farm", kind: "text" },
  { key: "set_date", label: "Set date", kind: "date" },
  { key: "eggs_set", label: "Eggs set", kind: "int" },
  { key: "candling_date", label: "Candling date", kind: "date" },
  { key: "candling_loss", label: "Candling loss", kind: "int" },
  { key: "hatch_date", label: "Hatch date", kind: "date" },
  { key: "fertility_pct", label: "Fertility %", kind: "decimal" },
  { key: "chicks_hatched", label: "Chicks hatched", kind: "int" },
  { key: "grade_a", label: "Grade A", kind: "int" },
  { key: "grade_b", label: "Grade B", kind: "int" },
  { key: "cull_chicks", label: "Cull chicks", kind: "int" },
  { key: "remarks", label: "Remarks", kind: "text" },
];