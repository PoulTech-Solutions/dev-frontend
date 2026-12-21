import {
  getRecordBook,
  getRecordBookByUnit,
  type RecordBookQuery,
  type RecordBookResponse,
} from "../services/mitraService";
import type { LayerPeriod, ShedDailyRecord, ShedFlockBook } from "./farmRecordTypes";
import { calcFeedPerBirdG, calcLayPercent, sortRecords } from "./farmRecordCalc";
import { localIsoDate } from "./dateInput";

export const RECORD_BOOK_CYCLE_DAYS = 714;
export const RECORD_BOOK_CYCLE_WEEKS = 102;
/** Must match backend `RECORD_BOOK_MAX_DAY_SPAN` (mitra/record_book.py). */
export const RECORD_BOOK_MAX_DAY_SPAN = 35;

async function getRecordBookSlice(
  farmId: string | null | undefined,
  unitId: string,
  query: RecordBookQuery,
): Promise<RecordBookResponse> {
  if (farmId) return getRecordBook(farmId, unitId, query);
  return getRecordBookByUnit(unitId, query);
}

/** Full 714-day scaffold from flock entry age through cycle end (for PDF export). */
export async function fetchFullRecordBook(
  farmId: string | null | undefined,
  unitId: string,
  startAgeDay: number,
  endAgeDay = RECORD_BOOK_CYCLE_DAYS,
): Promise<RecordBookResponse> {
  const dayFrom = Math.max(1, Math.min(startAgeDay, endAgeDay));
  let merged: RecordBookResponse | null = null;
  for (let from = dayFrom; from <= endAgeDay; from += RECORD_BOOK_MAX_DAY_SPAN) {
    const to = Math.min(from + RECORD_BOOK_MAX_DAY_SPAN - 1, endAgeDay);
    const slice = await getRecordBookSlice(farmId, unitId, {
      include_days: true,
      include_weeks: false,
      day_from: from,
      day_to: to,
    });
    merged = mergeRecordBookMeta(merged, slice);
  }
  const weekMeta = await getRecordBookSlice(farmId, unitId, {
    include_days: false,
    include_weeks: true,
    day_from: dayFrom,
    day_to: endAgeDay,
  });
  return mergeRecordBookMeta(merged, weekMeta)!;
}

function layerPeriod(phaseId: string): LayerPeriod {
  return phaseId === "growing" ? "growing" : "laying";
}

export function dayRangeForWeek(weekNo: number): { day_from: number; day_to: number } {
  const day_from = (weekNo - 1) * 7 + 1;
  const day_to = Math.min(weekNo * 7, RECORD_BOOK_CYCLE_DAYS);
  return { day_from, day_to };
}

export function ageDayFromHatch(hatchDate: string, asOf = new Date()): number {
  if (!hatchDate) return 1;
  const hatch = new Date(`${hatchDate}T12:00:00`);
  const ref = new Date(asOf);
  ref.setHours(12, 0, 0, 0);
  const diff = Math.round((ref.getTime() - hatch.getTime()) / 86_400_000);
  return Math.max(1, Math.min(RECORD_BOOK_CYCLE_DAYS, diff + 1));
}

export function weekNoFromAgeDay(ageDay: number): number {
  return Math.max(1, Math.min(RECORD_BOOK_CYCLE_WEEKS, Math.ceil(ageDay / 7)));
}

/** Calendar date for flock age day N (Day 1 = hatch date). */
export function calendarDateForAgeDay(hatchDate: string, ageDay: number): string {
  const hatch = hatchDate?.trim();
  if (!hatch) return localIsoDate();
  const date = new Date(`${hatch}T00:00:00`);
  if (Number.isNaN(date.getTime())) return hatch;
  date.setDate(date.getDate() + Math.max(0, ageDay - 1));
  return localIsoDate(date);
}

export function mapRecordBookDays(days: RecordBookResponse["days"]): ShedDailyRecord[] {
  return days.map((row) => {
    const feedKg = row.feed_kg ?? 0;
    const flockSize = row.opening_birds;
    const eggNumbers = row.egg_numbers ?? undefined;
    const eggTrays = row.egg_trays ?? undefined;
    const period = layerPeriod(row.phase_id);
    return {
      id: row.record_id ?? `scaffold-${row.age_days}`,
      date: row.record_date,
      dayNumber: row.age_days,
      period,
      flockSize,
      mortality: row.mortality,
      feedKg,
      feedPerBirdG: row.feed_g_per_bird ?? calcFeedPerBirdG(feedKg, flockSize),
      eggTrays: period === "laying" ? eggTrays : undefined,
      eggNumbers: period === "laying" ? eggNumbers : undefined,
      layPercent:
        period === "laying"
          ? row.lay_percent ?? (eggNumbers != null ? calcLayPercent(eggNumbers, flockSize) : undefined)
          : undefined,
      operationsVaccination: row.filled ? row.operations_vaccination ?? undefined : undefined,
      medication: row.filled ? row.medication ?? undefined : undefined,
      remark: row.filled ? row.remarks ?? undefined : undefined,
      filled: row.filled,
      typeData: row.filled
        ? {
            ...(row.culls_removed != null ? { culls_removed: row.culls_removed } : {}),
            ...(row.good_eggs != null ? { good_eggs: row.good_eggs } : {}),
            ...(row.broken_eggs != null ? { broken_eggs: row.broken_eggs } : {}),
          }
        : undefined,
    };
  });
}

export function flockBookFromRecordBook(rb: RecordBookResponse, prev?: ShedFlockBook): ShedFlockBook {
  const mergedDays = sortRecords(mapRecordBookDays(rb.days));
  const prevRecords = prev?.dailyRecords ?? [];
  const byDay = new Map(prevRecords.map((row) => [row.dayNumber, row]));
  for (const row of mergedDays) {
    byDay.set(row.dayNumber, row);
  }
  const dailyRecords = sortRecords([...byDay.values()]);
  return {
    birdType: "layer",
    hatchDate: rb.hatch_date ?? prev?.hatchDate ?? "",
    chicksReceived: rb.chicks_received ?? prev?.chicksReceived ?? 0,
    transportMortality: rb.transport_mortality ?? 0,
    proprietor: rb.proprietor ?? prev?.proprietor ?? "",
    henHoused: rb.hen_housed ?? prev?.henHoused ?? 0,
    period: dailyRecords[dailyRecords.length - 1]?.period ?? prev?.period ?? "growing",
    dailyRecords,
    hatcheryBatches: prev?.hatcheryBatches,
  };
}

export function mergeRecordBookMeta(
  base: RecordBookResponse | null,
  slice: RecordBookResponse,
): RecordBookResponse {
  if (!base) return slice;
  const dayMap = new Map(base.days.map((row) => [row.age_days, row]));
  for (const row of slice.days) {
    dayMap.set(row.age_days, row);
  }
  return {
    ...slice,
    days: [...dayMap.values()].sort((a, b) => a.age_days - b.age_days),
    weeks: slice.weeks.length ? slice.weeks : base.weeks,
  };
}

export function weekFooterSummaryLine(
  weekNo: number,
  rb: RecordBookResponse | null,
): string | null {
  if (!rb) return null;
  const week = rb.weeks.find((item) => item.week_no === weekNo);
  if (!week) return null;
  const f = week.footer;
  const parts = [
    `Week ${weekNo}`,
    `Flock ${f.ending_flock}`,
    `Mortality ${f.total_mortality}`,
    `Culls ${f.total_culls ?? 0}`,
    `Feed ${f.total_feed_kg}`,
    `Feed/bird ${f.avg_feed_per_bird_g} g`,
    `Std feed ${f.std_feed_g} g`,
  ];
  if (weekNo === 1) {
    parts.push(`ECM ${Math.round(f.ecm)}`);
    parts.push(`Cum culls ${f.cumulative_culls ?? 0}`);
  } else {
    parts.push(`Cum mort ${f.cumulative_mortality ?? 0}`);
    parts.push(`Cum culls ${f.cumulative_culls ?? 0}`);
  }
  return parts.join(" · ");
}