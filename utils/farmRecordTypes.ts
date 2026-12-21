import { localIsoDate } from "./dateInput";

export type LayerPeriod = "growing" | "laying";

export interface ShedDailyRecord {
  id: string;
  date: string;
  dayNumber: number;
  period: LayerPeriod;
  flockSize: number;
  mortality: number;
  feedKg: number;
  feedPerBirdG: number;
  eggTrays?: number;
  eggNumbers?: number;
  layPercent?: number;
  operationsVaccination?: string;
  medication?: string;
  remark?: string;
  /** Farm-type fields aligned with Mitra daily `data` schema (culls, lift, breeder, …). */
  typeData?: Record<string, number | string>;
  /** False on scaffold days the user has not saved. */
  filled?: boolean;
}

export interface LocalHatcheryBatch {
  id: string;
  batchCode: string;
  sourceFarm?: string;
  setDate?: string;
  eggsSet?: number;
  candlingDate?: string;
  candlingLoss?: number;
  hatchDate?: string;
  fertilityPct?: number;
  chicksHatched?: number;
  gradeA?: number;
  gradeB?: number;
  cullChicks?: number;
  remarks?: string;
}

export interface ShedFlockBook {
  birdType: "layer";
  hatchDate: string;
  chicksReceived: number;
  transportMortality?: number;
  proprietor: string;
  henHoused: number;
  period: LayerPeriod;
  dailyRecords: ShedDailyRecord[];
  /** Demo/local hatchery batches when API is off. */
  hatcheryBatches?: LocalHatcheryBatch[];
}

export function emptyFlockBook(overrides?: Partial<ShedFlockBook>): ShedFlockBook {
  return {
    birdType: "layer",
    hatchDate: localIsoDate(),
    chicksReceived: 0,
    proprietor: "",
    henHoused: 0,
    period: "growing",
    dailyRecords: [],
    ...overrides,
  };
}
