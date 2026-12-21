import { resolvePhase } from "./farmRecordPhases";
import type { LayerPeriod, ShedDailyRecord, ShedFlockBook } from "./farmRecordTypes";
import { localIsoDate } from "./dateInput";

const EGGS_PER_TRAY = 30;

export function dayNumberFromHatch(hatchDate: string, entryDate: string): number {
  const hatch = new Date(`${hatchDate}T00:00:00`);
  const entry = new Date(`${entryDate}T00:00:00`);
  if (Number.isNaN(hatch.getTime()) || Number.isNaN(entry.getTime())) return 1;
  const diff = Math.floor((entry.getTime() - hatch.getTime()) / 86_400_000) + 1;
  return Math.max(1, diff);
}

export function calcFeedPerBirdG(feedKg: number, flockSize: number): number {
  if (!flockSize || flockSize <= 0 || !feedKg) return 0;
  return Math.round(((feedKg * 1000) / flockSize) * 100) / 100;
}

export function calcEggNumbers(trays: number, looseEggs = 0): number {
  return Math.max(0, Math.round(trays * EGGS_PER_TRAY + looseEggs));
}

export function calcLayPercent(eggNumbers: number, flockSize: number): number {
  if (!flockSize || flockSize <= 0 || !eggNumbers) return 0;
  return Math.round((eggNumbers / flockSize) * 10000) / 100;
}

export function closingFlockSize(openingFlockSize: number, mortality: number, culls = 0): number {
  return Math.max(0, openingFlockSize - Math.max(0, mortality) - Math.max(0, culls));
}

export function cullsOf(record: ShedDailyRecord): number {
  return Number(record.typeData?.culls_removed) || 0;
}

export function recordClosing(record: ShedDailyRecord): number {
  return closingFlockSize(record.flockSize, record.mortality, cullsOf(record));
}

/** Opening flock for an age day: the row's own value, else placement minus earlier losses. */
export function openingForDay(records: ShedDailyRecord[], dayNumber: number, placement: number): number {
  const row = records.find((item) => item.dayNumber === dayNumber);
  if (row) return row.flockSize;
  return records
    .filter((item) => item.dayNumber < dayNumber)
    .reduce((flock, item) => closingFlockSize(flock, item.mortality, cullsOf(item)), placement);
}

/**
 * Re-derive every day's opening flock from placement. Needs the complete set of saved days.
 * Stored flock sizes are snapshots and are ignored.
 */
export function carryForwardFlock(records: ShedDailyRecord[], placement: number): ShedDailyRecord[] {
  if (placement <= 0) return sortRecords(records);
  let flock = placement;
  return sortRecords(records).map((record) => {
    const next: ShedDailyRecord = {
      ...record,
      flockSize: flock,
      feedPerBirdG: record.feedKg > 0 ? calcFeedPerBirdG(record.feedKg, flock) : record.feedPerBirdG,
      layPercent: record.eggNumbers ? calcLayPercent(record.eggNumbers, flock) : record.layPercent,
    };
    flock = recordClosing(next);
    return next;
  });
}

export function sortRecords(records: ShedDailyRecord[]): ShedDailyRecord[] {
  return [...records].sort((a, b) => a.date.localeCompare(b.date) || a.dayNumber - b.dayNumber);
}

export function latestFlockSize(book: ShedFlockBook): number {
  const sorted = sortRecords(book.dailyRecords);
  const last = sorted[sorted.length - 1];
  if (!last) return book.henHoused || book.chicksReceived || 0;
  return recordClosing(last);
}

function isoDate(date: Date): string {
  return localIsoDate(date);
}

function addDaysIso(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate(new Date());
  date.setDate(date.getDate() + days);
  return isoDate(date);
}

const CYCLE_DAYS = 714;

export function isPersistedDailyRecord(record: ShedDailyRecord): boolean {
  if (record.id.startsWith("scaffold-")) return false;
  if (record.filled === false) return false;
  return true;
}

function ageDayToday(hatchDate: string, asOf = new Date()): number {
  if (!hatchDate.trim()) return 1;
  const hatch = new Date(`${hatchDate.trim()}T12:00:00`);
  const ref = new Date(asOf);
  ref.setHours(12, 0, 0, 0);
  const diff = Math.round((ref.getTime() - hatch.getTime()) / 86_400_000);
  return Math.max(1, Math.min(CYCLE_DAYS, diff + 1));
}

function calendarDateForAgeDay(hatchDate: string, ageDay: number): string {
  const hatch = hatchDate.trim();
  if (!hatch) return isoDate(new Date());
  const date = new Date(`${hatch}T00:00:00`);
  if (Number.isNaN(date.getTime())) return hatch;
  date.setDate(date.getDate() + Math.max(0, ageDay - 1));
  return isoDate(date);
}

/**
 * Default date for Add record:
 * - First saved row → flock entry age day (GPD/PPD/HHD milestone).
 * - Afterwards → calendar day matching **today's flock age** (not day-after-last-save).
 */
export function addRecordTargetDate(book: ShedFlockBook, minAgeDay: number): string {
  const hatch = book.hatchDate?.trim();
  if (!hatch) return isoDate(new Date());
  const hasSaved = book.dailyRecords.some(isPersistedDailyRecord);
  if (!hasSaved) return calendarDateForAgeDay(hatch, Math.max(1, minAgeDay));
  const todayAge = ageDayToday(hatch);
  const targetAge = Math.max(minAgeDay, Math.min(CYCLE_DAYS, todayAge));
  return calendarDateForAgeDay(hatch, targetAge);
}

/** Age days in [minAgeDay, targetAgeDay) with no saved daily row. */
export function missingEntryDaysBefore(book: ShedFlockBook, minAgeDay: number, targetAgeDay: number): number {
  const saved = new Set(
    book.dailyRecords.filter(isPersistedDailyRecord).map((record) => record.dayNumber),
  );
  let gaps = 0;
  for (let day = minAgeDay; day < targetAgeDay; day += 1) {
    if (!saved.has(day)) gaps += 1;
  }
  return gaps;
}

/** @deprecated Use addRecordTargetDate — kept for older callers. */
export function nextEntryDate(book: ShedFlockBook): string {
  return addRecordTargetDate(book, 1);
}

export function buildDailyRecord(input: {
  id?: string;
  date: string;
  hatchDate: string;
  period?: LayerPeriod;
  flockSize: number;
  mortality: number;
  feedKg: number;
  eggTrays?: number;
  eggNumbers?: number;
  operationsVaccination?: string;
  medication?: string;
  remark?: string;
  typeData?: Record<string, number | string>;
}): ShedDailyRecord {
  const dayNumber = dayNumberFromHatch(input.hatchDate, input.date);
  const phase = resolvePhase(dayNumber);
  const period = input.period ?? phase.period;
  const mortality = Math.max(0, Number(input.mortality) || 0);
  const flockSize = Math.max(0, Number(input.flockSize) || 0);
  const feedKg = Math.max(0, Number(input.feedKg) || 0);
  const eggTrays = period === "laying" ? Math.max(0, Number(input.eggTrays) || 0) : undefined;
  const eggNumbers =
    period === "laying"
      ? Math.max(0, Number(input.eggNumbers) || calcEggNumbers(eggTrays ?? 0))
      : undefined;

  return {
    id: input.id ?? `rec-${Date.now()}`,
    date: input.date,
    dayNumber,
    period,
    flockSize,
    mortality,
    feedKg,
    feedPerBirdG: calcFeedPerBirdG(feedKg, flockSize),
    eggTrays,
    eggNumbers,
    layPercent: period === "laying" ? calcLayPercent(eggNumbers ?? 0, flockSize) : undefined,
    operationsVaccination: input.operationsVaccination?.trim() || undefined,
    medication: input.medication?.trim() || undefined,
    remark: input.remark?.trim() || undefined,
    typeData: input.typeData && Object.keys(input.typeData).length ? { ...input.typeData } : undefined,
  };
}

export function formatNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  return Number.isInteger(value) ? String(value) : value.toFixed(digits);
}
