import { recordClosing } from "./farmRecordCalc";
import { formatNumber } from "./farmRecordCalc";
import { isoToSlashDate } from "./dateInput";
import {
  LAYER_PHASES,
  resolvePhase,
  weekFromDayNumber,
  type LayerPhaseInfo,
  type SheetKind,
} from "./farmRecordPhases";
import type { ShedDailyRecord, ShedFlockBook } from "./farmRecordTypes";

/** Exact Farm Record Book PDF palette */
export const SHEET_COLORS = {
  farmBlue: "#1D4ED8",
  farmBlueText: "#FFFFFF",
  phaseYellow: "#FACC15",
  phaseYellowText: "#0F172A",
  metaBlue: "#93C5FD",
  metaText: "#0F172A",
  /** Column header row (Date | Days | …) — medium blue, white text */
  headerBg: "#2563EB",
  headerText: "#FFFFFF",
  grid: "#0F172A",
  rowA: "#FFEDD5",
  rowB: "#EFF6FF",
  ink: "#0F172A",
} as const;

export type SheetColKey =
  | "date"
  | "day"
  | "flock"
  | "mort"
  | "feed"
  | "fpb"
  | "remark"
  | "ops"
  | "med"
  | "trays"
  | "eggs"
  | "pct"
  | "hhe";

export interface SheetColumn {
  key: SheetColKey | `type:${string}`;
  label: string;
  /** Relative width for layout */
  width: number;
  align: "left" | "right" | "center";
}

/** Growing sheet column order matches the PDF exactly. */
export const GROWING_COLUMNS: SheetColumn[] = [
  { key: "date", label: "Date", width: 92, align: "left" },
  { key: "day", label: "Days", width: 52, align: "center" },
  { key: "flock", label: "Flock size", width: 78, align: "right" },
  { key: "mort", label: "Mortality", width: 72, align: "right" },
  { key: "feed", label: "Feed(kg)", width: 70, align: "right" },
  { key: "fpb", label: "Feed/bird(gm)", width: 96, align: "right" },
  { key: "ops", label: "Operations/Vaccination", width: 170, align: "left" },
  { key: "med", label: "Medication", width: 120, align: "left" },
  { key: "remark", label: "Remark", width: 140, align: "left" },
];

/** Laying sheet from week 18: farmer types good eggs and breakage; trays and HD% are calculated. */
export const LAYING_COLUMNS: SheetColumn[] = [
  { key: "date", label: "Date", width: 92, align: "left" },
  { key: "day", label: "Age (Days)", width: 72, align: "center" },
  { key: "flock", label: "Flock size", width: 78, align: "right" },
  { key: "mort", label: "Mortality", width: 72, align: "right" },
  { key: "type:culls_removed", label: "Culls", width: 64, align: "right" },
  { key: "type:good_eggs", label: "Good eggs", width: 78, align: "right" },
  { key: "type:broken_eggs", label: "Breakage", width: 72, align: "right" },
  { key: "trays", label: "Trays", width: 64, align: "right" },
  { key: "pct", label: "HD%", width: 64, align: "right" },
  { key: "hhe", label: "HHE", width: 64, align: "right" },
  { key: "feed", label: "Feeding (kgs)", width: 88, align: "right" },
  { key: "fpb", label: "Feeding (gm/b/d)", width: 110, align: "right" },
  { key: "remark", label: "Remark", width: 140, align: "left" },
];

export function columnsForSheet(sheet: SheetKind): SheetColumn[] {
  return sheet === "growing" ? GROWING_COLUMNS : LAYING_COLUMNS;
}

/** Exact phase banner titles as printed on the Farm Record Book. */
export const PHASE_BANNER_TITLE: Record<string, string> = {
  growing: "Growing Period/Rearing Period",
  pre_layer_phase1: "Laying Period (Pre-Layer & Phase-1)",
  phase2: "Laying Period (Phase-2)",
  phase3: "Laying Period (Phase-3)",
};

export function phaseBannerTitle(phase: LayerPhaseInfo): string {
  return PHASE_BANNER_TITLE[phase.id] ?? phase.title;
}

function blankUntilSaved(record: ShedDailyRecord, key: SheetColKey): boolean {
  return record.filled === false && key !== "date" && key !== "day" && key !== "flock";
}

export function cellValue(record: ShedDailyRecord, key: SheetColKey): string {
  if (blankUntilSaved(record, key)) return "";
  switch (key) {
    case "date":
      return isoToSlashDate(record.date) || record.date;
    case "day":
      return String(record.dayNumber);
    case "flock":
      return String(record.flockSize);
    case "mort":
      return String(record.mortality);
    case "feed":
      return formatNumber(record.feedKg, 2);
    case "fpb":
      return formatNumber(record.feedPerBirdG, 2);
    case "remark":
      return record.remark?.trim() || "";
    case "ops":
      return record.operationsVaccination?.trim() || "";
    case "med":
      return record.medication?.trim() || "";
    case "trays":
      return formatNumber(record.eggTrays ?? 0, 2);
    case "eggs":
      return String(record.eggNumbers ?? 0);
    case "pct":
      return formatNumber(record.layPercent ?? 0, 2);
    case "hhe":
      return "";
    default:
      return "";
  }
}

export function displayCell(record: ShedDailyRecord, key: SheetColKey): string {
  const value = cellValue(record, key);
  if (key === "ops" || key === "med" || key === "remark") {
    if (record.filled === false) return "—";
    return value || "N/A";
  }
  return value;
}

function typeNum(record: ShedDailyRecord, field: string): number {
  const raw = record.typeData?.[field];
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/**
 * Totals / averages for a week or month block (client flock-book summary row).
 * Sums consumed quantities; averages feed/bird and lay %; ending flock size.
 */
export function summarizeGroupCells(
  items: ShedDailyRecord[],
  cols: SheetColumn[],
  opts: { label: string; mode: "week" | "month"; henHoused?: number },
): Record<string, string> {
  const days = items.length;
  const sumMort = items.reduce((s, r) => s + (r.mortality || 0), 0);
  const sumFeed = items.reduce((s, r) => s + (r.feedKg || 0), 0);
  const fedItems = items.filter((r) => (r.feedPerBirdG || 0) > 0);
  const sumFpb = fedItems.reduce((s, r) => s + r.feedPerBirdG, 0);
  const sumEggs = items.reduce((s, r) => s + (r.eggNumbers || 0), 0);
  const sumTrays = items.reduce((s, r) => s + (r.eggTrays || 0), 0);
  const sumCulls = items.reduce((s, r) => s + typeNum(r, "culls_removed"), 0);
  const avgLay =
    days > 0 ? items.reduce((s, r) => s + (r.layPercent || 0), 0) / days : 0;
  // Same method as the server's week summary: days without feed are left out.
  const avgFpb = fedItems.length ? sumFpb / fedItems.length : 0;
  const last = items[items.length - 1];
  const first = items[0];
  const dayRange =
    first && last
      ? first.dayNumber === last.dayNumber
        ? String(first.dayNumber)
        : `${first.dayNumber}–${last.dayNumber}`
      : "";

  const out: Record<string, string> = {};
  for (const col of cols) {
    const key = col.key;
    if (key === "date") {
      out[key] = opts.label;
      continue;
    }
    if (key === "day") {
      out[key] = opts.mode === "week" && last ? String(last.dayNumber) : dayRange;
      continue;
    }
    if (key === "flock") {
      out[key] = last ? String(recordClosing(last)) : "—";
      continue;
    }
    if (key === "mort") {
      out[key] = String(sumMort);
      continue;
    }
    if (key === "feed") {
      out[key] = formatNumber(sumFeed, 2);
      continue;
    }
    if (key === "fpb") {
      out[key] = formatNumber(avgFpb, 2);
      continue;
    }
    if (key === "eggs") {
      out[key] = String(sumEggs);
      continue;
    }
    if (key === "trays") {
      out[key] = formatNumber(sumTrays, 2);
      continue;
    }
    if (key === "pct") {
      const eggItems = items.filter((r) => (r.eggNumbers ?? 0) > 0);
      const birds = eggItems.reduce((s, r) => s + (r.flockSize || 0), 0);
      const eggs = eggItems.reduce((s, r) => s + (r.eggNumbers || 0), 0);
      out[key] = birds > 0 ? formatNumber((eggs / birds) * 100, 2) : formatNumber(avgLay, 2);
      continue;
    }
    if (key === "hhe") {
      out[key] =
        opts.henHoused && sumEggs > 0 ? formatNumber((sumEggs / opts.henHoused) * 100, 2) : "—";
      continue;
    }
    if (key === "remark") {
      out[key] = "—";
      continue;
    }
    if (key === "ops" || key === "med") {
      out[key] = "—";
      continue;
    }
    if (key.startsWith("type:")) {
      const field = key.slice(5);
      if (field === "culls_removed") {
        out[key] = String(sumCulls);
        continue;
      }
      const sum = items.reduce((s, r) => s + typeNum(r, field), 0);
      const isPct = field.includes("pct") || field.includes("percent");
      const isAvg = field.includes("avg") || field.includes("weight") || isPct || field === "fcr";
      if (isAvg) {
        out[key] = days ? formatNumber(sum / days, 2) : "—";
      } else {
        out[key] = Number.isInteger(sum) ? String(sum) : formatNumber(sum, 2);
      }
      continue;
    }
    out[key] = "—";
  }
  return out;
}

export interface PhaseMetaItem {
  label: string;
  value: string;
}

export function formatHatchDisplay(iso: string): string {
  if (!iso || iso.length < 10) return iso || "—";
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y.slice(2)}`;
}

/**
 * Middle title row between farm/phase banner and Date|Days headers.
 * Exact labels from the Farm Record Book spreadsheet.
 */
export function phaseMetaItems(
  phase: LayerPhaseInfo,
  book: ShedFlockBook,
  phaseRecords: ShedDailyRecord[],
): PhaseMetaItem[] {
  const first = phaseRecords[0];
  const henHoused = first?.flockSize ?? book.henHoused ?? book.chicksReceived ?? 0;
  const proprietor = book.proprietor?.trim() || "";

  if (phase.id === "growing") {
    return [
      { label: "Hatch Date", value: formatHatchDisplay(book.hatchDate) },
      { label: "Received chick", value: String(book.chicksReceived || 0) },
      { label: "Transport Mortality", value: "" },
    ];
  }

  const avgBwt =
    phase.id === "pre_layer_phase1" ? "1150gm" : phase.id === "phase2" ? "" : phase.id === "phase3" ? "" : "";

  const items: PhaseMetaItem[] = [
    { label: "Total Hen-Housed Birds", value: String(henHoused) },
    { label: "Avg Bwt at inhoused", value: avgBwt },
  ];
  if (phase.id === "pre_layer_phase1") {
    items.push({ label: "Costing per bird", value: "" });
  }
  items.push({ label: "Proprietor", value: proprietor });
  return items;
}

/** Render as `Label= value` for a meta cell (blank value still shows `Label=`). */
export function formatMetaCell(item: PhaseMetaItem): string {
  const value = item.value?.trim() ?? "";
  return value ? `${item.label}= ${value}` : `${item.label}=`;
}

export function groupRecordsByPhase(records: ShedDailyRecord[]): {
  phase: LayerPhaseInfo;
  records: ShedDailyRecord[];
}[] {
  return LAYER_PHASES.map((phase) => ({
    phase,
    records: records.filter((record) => resolvePhase(record.dayNumber).id === phase.id),
  })).filter((section) => section.records.length > 0 || records.length === 0);
}

export function weekRangeLabel(phase: LayerPhaseInfo): string {
  return phase.weekTo ? `Weeks ${phase.weekFrom}–${phase.weekTo}` : `Weeks ${phase.weekFrom}+`;
}

export { weekFromDayNumber, resolvePhase, LAYER_PHASES };
