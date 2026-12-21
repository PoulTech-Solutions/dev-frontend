import { localIsoDate } from "./dateInput";

/** Align with backend `flock_stats.max_cycle_days` / record date rules. */

export function lastAllowedRecordDate(hatchIso: string, maxCycleDays: number): string {
  const hatch = new Date(`${hatchIso}T00:00:00`);
  if (Number.isNaN(hatch.getTime())) return hatchIso;
  hatch.setDate(hatch.getDate() + Math.max(1, maxCycleDays) - 1);
  return localIsoDate(hatch);
}

export type MitraRecordDateCheck = {
  hatchDate: string;
  recordDate: string;
  maxCycleDays: number;
  allowFuture: boolean;
};

export function validateMitraRecordDate(input: MitraRecordDateCheck): string | null {
  const { hatchDate, recordDate, maxCycleDays, allowFuture } = input;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(hatchDate.trim())) {
    return "Set hatch date in flock setup before adding daily records.";
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(recordDate.trim())) {
    return "Enter a full date (YYYY/MM/DD).";
  }
  if (recordDate < hatchDate) {
    return "Record date cannot be before hatch date.";
  }
  const last = lastAllowedRecordDate(hatchDate, maxCycleDays);
  if (recordDate > last) {
    return "Record date is outside the allowed cycle for this farm type.";
  }
  if (!allowFuture) {
    const today = localIsoDate();
    if (recordDate > today) {
      return "Record date cannot be in the future.";
    }
  }
  return null;
}