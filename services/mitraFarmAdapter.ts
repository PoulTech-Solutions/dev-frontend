import {
  calcFeedPerBirdG,
  calcLayPercent,
  dayNumberFromHatch,
  latestFlockSize,
  carryForwardFlock,
  recordClosing,
  sortRecords,
} from "../utils/farmRecordCalc";
import { resolvePhase } from "../utils/farmRecordPhases";
import {
  mergeTypeFieldsIntoMitraPayload,
  readTypeFieldsFromMitraData,
  resolveDailyProfile,
  type DailyRecordProfile,
} from "../utils/mitraDailyProfiles";
import {
  emptyFlockBook,
  type LocalHatcheryBatch,
  type ShedDailyRecord,
  type ShedFlockBook,
} from "../utils/farmRecordTypes";
import type { FarmPortfolioSummary, SavedFarm, SavedShed } from "./localRecords";
import { generateFarmRecordPdf, shareFarmRecordPdf } from "../utils/farmRecordPdf";
import {
  ageDayFromHatch,
  dayRangeForWeek,
  fetchFullRecordBook,
  flockBookFromRecordBook,
  mergeRecordBookMeta,
  RECORD_BOOK_CYCLE_DAYS,
  weekNoFromAgeDay,
} from "../utils/recordBookApi";
import { recordBookStartAgeDay } from "../utils/layerFlockSetup";
import {
  addMitraShed,
  createMitraFarm,
  deleteDailyRecord,
  deleteMitraFarm,
  getFarmUnit,
  getMitraFarm,
  getRecordBook,
  listAllDailyRecords,
  listMitraFarms,
  type FarmUnit,
  type FarmUnitCreateRequest,
  type FarmUnitType,
  type HatcheryBatch,
  type MitraDailyRecord,
  type MitraFarm,
  type RecordBookResponse,
  type ShedCreateRequest,
  updateDailyRecord,
  updateFarmUnit,
  upsertDailyRecord,
} from "./mitraService";
import { localIsoDate } from "../utils/dateInput";

const OPS_PREFIX = "ops:";
const MED_PREFIX = "med:";

function placeFromUnit(unit: FarmUnit): string {
  return [unit.village_city, unit.district, unit.state].filter(Boolean).join(", ") || unit.district;
}

function textField(raw: unknown): string | undefined {
  return typeof raw === "string" && raw.trim() ? raw.trim() : undefined;
}

/** Older rows packed ops/med into remarks. New rows store each field on its own key. */
function parseRemarks(raw: unknown): {
  operationsVaccination?: string;
  medication?: string;
  remark?: string;
} {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text) return {};
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  let operationsVaccination: string | undefined;
  let medication: string | undefined;
  const rest: string[] = [];
  for (const line of lines) {
    if (line.toLowerCase().startsWith(OPS_PREFIX)) {
      operationsVaccination = line.slice(OPS_PREFIX.length).trim();
    } else if (line.toLowerCase().startsWith(MED_PREFIX)) {
      medication = line.slice(MED_PREFIX.length).trim();
    } else {
      rest.push(line);
    }
  }
  return {
    operationsVaccination,
    medication,
    remark: rest.join("\n") || undefined,
  };
}

function num(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function profileForFarmType(farmType: FarmUnitType | string | undefined): DailyRecordProfile {
  return resolveDailyProfile(farmType);
}

export function mitraRecordToShedDaily(
  record: MitraDailyRecord,
  hatchDate: string,
  farmType?: FarmUnitType | string,
): ShedDailyRecord {
  const data = record.data ?? {};
  const profile = profileForFarmType(farmType);
  const opening = num(data.opening_birds, num(data.closing_birds));
  const mortality = num(data.mortality);
  const feedKg = num(data.feed_kg);
  const eggTrays = data.egg_trays != null ? num(data.egg_trays) : undefined;
  const eggNumbers = data.egg_numbers != null ? num(data.egg_numbers) : undefined;
  const dayNumber = data.age_days != null ? num(data.age_days, 1) : dayNumberFromHatch(hatchDate || record.record_date, record.record_date);
  const phase = resolvePhase(Math.max(1, dayNumber));
  const packed = parseRemarks(data.remarks);
  const operationsVaccination = textField(data.operations_vaccination) ?? packed.operationsVaccination;
  const medication = textField(data.medication) ?? packed.medication;
  const remark =
    textField(data.operations_vaccination) || textField(data.medication)
      ? textField(data.remarks)
      : packed.remark;
  const typeData = readTypeFieldsFromMitraData(data, profile);
  if (typeData.good_eggs == null && eggNumbers != null && profile === "layer_like") {
    const broken = Number(typeData.broken_eggs ?? 0) || 0;
    typeData.good_eggs = Math.max(0, eggNumbers - broken);
  }

  return {
    id: record.id,
    date: record.record_date,
    dayNumber: Math.max(1, dayNumber),
    period: phase.period,
    flockSize: opening,
    mortality,
    feedKg,
    feedPerBirdG:
      data.feed_g_per_bird != null
        ? num(data.feed_g_per_bird)
        : calcFeedPerBirdG(feedKg, opening),
    eggTrays,
    eggNumbers,
    layPercent:
      data.lay_percent != null
        ? num(data.lay_percent)
        : eggNumbers != null
          ? calcLayPercent(eggNumbers, opening)
          : undefined,
    operationsVaccination,
    medication,
    remark,
    typeData,
  };
}

export function shedDailyToMitraPayload(
  record: ShedDailyRecord,
  farmType?: FarmUnitType | string,
): Record<string, unknown> {
  const profile = profileForFarmType(farmType);
  const closing = recordClosing(record);
  const payload: Record<string, unknown> = {
    age_days: record.dayNumber,
    opening_birds: record.flockSize,
    mortality: record.mortality,
    closing_birds: closing,
    feed_kg: record.feedKg,
    feed_g_per_bird: record.feedPerBirdG || calcFeedPerBirdG(record.feedKg, record.flockSize),
  };
  if (record.period === "laying" || record.eggNumbers != null || record.eggTrays != null) {
    if (record.eggNumbers != null) payload.egg_numbers = record.eggNumbers;
    if (record.eggTrays != null) payload.egg_trays = record.eggTrays;
    if (record.layPercent != null) payload.lay_percent = record.layPercent;
  }
  if (record.operationsVaccination?.trim()) payload.operations_vaccination = record.operationsVaccination.trim();
  if (record.medication?.trim()) payload.medication = record.medication.trim();
  if (record.remark?.trim()) payload.remarks = record.remark.trim();
  return mergeTypeFieldsIntoMitraPayload(payload, record.typeData, profile);
}

export function unitToFlockBook(unit: FarmUnit, daily: MitraDailyRecord[]): ShedFlockBook {
  const hatchDate = unit.hatch_date || localIsoDate();
  const chicks = unit.chicks_received ?? unit.birds_placed ?? 0;
  const transport = unit.transport_mortality ?? 0;
  const hen = unit.birds_placed ?? Math.max(0, chicks - transport);
  const records = carryForwardFlock(
    daily.map((row) => mitraRecordToShedDaily(row, hatchDate, unit.farm_type)),
    hen,
  );
  const last = records[records.length - 1];
  return emptyFlockBook({
    hatchDate,
    chicksReceived: chicks,
    transportMortality: transport,
    proprietor: unit.proprietor ?? "",
    henHoused: hen,
    period: last?.period ?? "growing",
    dailyRecords: records,
  });
}

export function unitToSavedShed(unit: FarmUnit, daily: MitraDailyRecord[] = []): SavedShed {
  const book = unitToFlockBook(unit, daily);
  const live =
    unit.live_birds != null
      ? unit.live_birds
      : book.dailyRecords.length
        ? latestFlockSize(book)
        : book.henHoused || unit.birds_placed || 0;
  const birds = String(live);
  return {
    id: unit.id,
    name: unit.name,
    birds,
    age: book.hatchDate,
    eggs: String(book.dailyRecords.reduce((sum, row) => sum + (row.eggNumbers ?? 0), 0) || ""),
    mortality: "",
    flockBook: book,
  };
}

function placeFromFarm(farm: MitraFarm): string {
  return [farm.village_city, farm.district, farm.state].filter(Boolean).join(", ") || farm.district;
}

export function mitraFarmToSavedFarm(
  farm: MitraFarm,
  dailyByUnit?: Map<string, MitraDailyRecord[]>,
): SavedFarm {
  const sheds = farm.sheds.map((unit) => unitToSavedShed(unit, dailyByUnit?.get(unit.id) ?? []));
  return {
    id: farm.id,
    userId: "",
    name: farm.name,
    place: placeFromFarm(farm),
    source: "user",
    farmType: farm.sheds[0]?.farm_type,
    sheds,
  };
}

/** @deprecated Prefer mitraFarmToSavedFarm — kept for single-unit helpers. */
export function unitToSavedFarm(unit: FarmUnit, daily: MitraDailyRecord[] = []): SavedFarm {
  const shed = unitToSavedShed(unit, daily);
  return {
    id: unit.farm_id || unit.id,
    userId: "",
    name: unit.name.startsWith("Shed ") ? placeFromUnit(unit) : unit.name,
    place: placeFromUnit(unit),
    source: "user",
    farmType: unit.farm_type,
    sheds: [shed],
  };
}

export function summarizeUnitsAsPortfolio(units: FarmUnit[], books?: Map<string, ShedFlockBook>): FarmPortfolioSummary {
  let liveBirds = 0;
  let recordDays = 0;
  let topFarmName: string | null = null;
  let topBirds = -1;
  const farmIds = new Set(units.map((u) => u.farm_id || u.id));

  units.forEach((unit) => {
    const book = books?.get(unit.id);
    const birds = book
      ? book.dailyRecords.length
        ? latestFlockSize(book)
        : book.henHoused || book.chicksReceived || unit.birds_placed || 0
      : unit.birds_placed || 0;
    liveBirds += birds;
    recordDays += book?.dailyRecords.length ?? 0;
    if (birds > topBirds) {
      topBirds = birds;
      topFarmName = unit.name;
    }
  });

  return {
    farmCount: farmIds.size,
    shedCount: units.length,
    liveBirds,
    recordDays,
    topFarmName,
  };
}

export async function loadMitraFarms(): Promise<SavedFarm[]> {
  const listed = await listMitraFarms();
  return listed.items.map((farm) => mitraFarmToSavedFarm(farm));
}

export async function loadMitraFarmShed(
  unitId: string,
): Promise<{ farm: SavedFarm; shed: SavedShed; unit: FarmUnit; recordBook?: RecordBookResponse } | null> {
  const unit = await getFarmUnit(unitId);
  let recordBook: RecordBookResponse | undefined;
  let flockBook: ShedFlockBook;
  const dailyFallback = await listAllDailyRecords(unitId);
  const fallbackBook = unitToFlockBook(unit, dailyFallback);

  if (unit.hatch_date && unit.farm_type === "layer") {
    try {
      const startAge = recordBookStartAgeDay(unit);
      const entryWeek = weekNoFromAgeDay(startAge);
      const todayWeek = weekNoFromAgeDay(ageDayFromHatch(unit.hatch_date!));
      const weeksToLoad = new Set<number>([entryWeek]);
      if (todayWeek >= entryWeek) weeksToLoad.add(todayWeek);
      recordBook = await getRecordBook(unit.farm_id, unitId, {
        include_days: false,
        include_weeks: true,
        day_from: 1,
        day_to: 7,
      });
      for (const weekNo of weeksToLoad) {
        const { day_from, day_to } = dayRangeForWeek(weekNo);
        const weekSlice = await getRecordBook(unit.farm_id, unitId, {
          include_days: true,
          include_weeks: false,
          day_from,
          day_to,
        });
        recordBook = mergeRecordBookMeta(recordBook, weekSlice);
      }
      flockBook = flockBookFromRecordBook(recordBook, fallbackBook);
      flockBook.hatcheryBatches = fallbackBook.hatcheryBatches;
    } catch {
      flockBook = fallbackBook;
    }
  } else {
    flockBook = fallbackBook;
  }

  const mitraFarm = await getMitraFarm(unit.farm_id);
  const farm = mitraFarmToSavedFarm(mitraFarm, new Map([[unit.id, dailyFallback]]));
  const shed = farm.sheds.find((s) => s.id === unit.id) ?? unitToSavedShed(unit, dailyFallback);
  const birds =
    recordBook?.live_birds != null
      ? String(recordBook.live_birds)
      : unit.live_birds != null
        ? String(unit.live_birds)
        : shed.birds;
  const shedWithBook = { ...shed, birds, flockBook };
  return {
    farm: {
      ...farm,
      name: recordBook?.farm_name ?? farm.name,
      farmType: unit.farm_type,
      sheds: farm.sheds.map((s) => (s.id === unit.id ? shedWithBook : s)),
    },
    shed: { ...shedWithBook, name: recordBook?.shed_name ?? shed.name },
    unit,
    recordBook,
  };
}

export async function createMitraFarmUnit(input: {
  name: string;
  place?: string;
  farm_type?: FarmUnitType;
  contact_phone: string;
  state: string;
  district: string;
  tehsil?: string;
  village_city?: string;
  pincode?: string;
  address_line1?: string;
  notes?: string;
  birds_placed?: number;
  hatch_date?: string;
  grower_purchase_date?: string;
  pullet_purchase_date?: string;
  hen_housed_date?: string;
  proprietor?: string;
}): Promise<SavedFarm> {
  const body: FarmUnitCreateRequest = {
    name: input.name.trim(),
    farm_type: input.farm_type ?? "layer",
    contact_phone: input.contact_phone.trim(),
    state: input.state.trim(),
    district: input.district.trim(),
    tehsil: input.tehsil?.trim() || null,
    village_city: input.village_city?.trim() || input.place?.trim() || null,
    pincode: input.pincode?.trim() || null,
    address_line1: input.address_line1?.trim() || null,
    notes: input.notes?.trim() || null,
    birds_placed: input.birds_placed ?? null,
    hatch_date: input.hatch_date || null,
    grower_purchase_date: input.grower_purchase_date || null,
    pullet_purchase_date: input.pullet_purchase_date || null,
    hen_housed_date: input.hen_housed_date || null,
    proprietor: input.proprietor?.trim() || null,
  };
  const farm = await createMitraFarm(body);
  return mitraFarmToSavedFarm(farm);
}

export async function addMitraShedToFarm(
  farmId: string,
  input: {
    farm_type?: FarmUnitType;
    birds_placed?: number;
    hatch_date?: string;
    grower_purchase_date?: string;
    pullet_purchase_date?: string;
    hen_housed_date?: string;
    proprietor?: string;
  },
): Promise<SavedFarm> {
  const body: ShedCreateRequest = {
    farm_type: input.farm_type ?? "layer",
    birds_placed: input.birds_placed ?? null,
    hatch_date: input.hatch_date || null,
    grower_purchase_date: input.grower_purchase_date || null,
    pullet_purchase_date: input.pullet_purchase_date || null,
    hen_housed_date: input.hen_housed_date || null,
    proprietor: input.proprietor?.trim() || null,
  };
  await addMitraShed(farmId, body);
  const farm = await getMitraFarm(farmId);
  return mitraFarmToSavedFarm(farm);
}

export async function deleteMitraFarmById(farmId: string): Promise<void> {
  await deleteMitraFarm(farmId);
}

export async function saveMitraFlockSetup(
  unitId: string,
  book: ShedFlockBook,
): Promise<{ farm: SavedFarm; shed: SavedShed }> {
  const chicks = book.chicksReceived || book.henHoused || 0;
  const transport = book.transportMortality ?? 0;
  const hen = book.henHoused || Math.max(0, chicks - transport);
  await updateFarmUnit(unitId, {
    hatch_date: book.hatchDate,
    chicks_received: chicks,
    transport_mortality: transport,
    birds_placed: hen,
    proprietor: book.proprietor || null,
  });
  const loaded = await loadMitraFarmShed(unitId);
  if (!loaded) throw new Error("Unit not found after setup save");
  return { farm: loaded.farm, shed: loaded.shed };
}

export async function saveMitraDailyEntry(
  unitId: string,
  record: ShedDailyRecord,
  opts?: { isEdit?: boolean; farmType?: FarmUnitType | string },
): Promise<{ farm: SavedFarm; shed: SavedShed }> {
  const farmType = opts?.farmType ?? (await getFarmUnit(unitId)).farm_type;
  const payload = {
    record_date: record.date,
    data: shedDailyToMitraPayload(record, farmType),
  };
  const looksLikeUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    record.id,
  );
  if (opts?.isEdit && looksLikeUuid) {
    await updateDailyRecord(unitId, record.id, payload);
  } else {
    await upsertDailyRecord(unitId, payload);
  }
  const loaded = await loadMitraFarmShed(unitId);
  if (!loaded) throw new Error("Unit not found after save");
  return { farm: loaded.farm, shed: loaded.shed };
}

export async function removeMitraDailyEntry(
  unitId: string,
  recordId: string,
): Promise<{ farm: SavedFarm; shed: SavedShed }> {
  const looksLikeUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    recordId,
  );
  if (looksLikeUuid) {
    await deleteDailyRecord(unitId, recordId);
  }
  const loaded = await loadMitraFarmShed(unitId);
  if (!loaded) throw new Error("Unit not found after delete");
  return { farm: loaded.farm, shed: loaded.shed };
}

const HATCHERY_KEY_MAP: Record<string, keyof LocalHatcheryBatch> = {
  batch_code: "batchCode",
  source_farm: "sourceFarm",
  set_date: "setDate",
  eggs_set: "eggsSet",
  candling_date: "candlingDate",
  candling_loss: "candlingLoss",
  hatch_date: "hatchDate",
  fertility_pct: "fertilityPct",
  chicks_hatched: "chicksHatched",
  grade_a: "gradeA",
  grade_b: "gradeB",
  cull_chicks: "cullChicks",
  remarks: "remarks",
};

export function hatcheryBatchToApiData(batch: LocalHatcheryBatch): Record<string, unknown> {
  const data: Record<string, unknown> = { batch_code: batch.batchCode.trim() };
  if (batch.sourceFarm?.trim()) data.source_farm = batch.sourceFarm.trim();
  if (batch.setDate?.trim()) data.set_date = batch.setDate.trim();
  if (batch.eggsSet != null) data.eggs_set = batch.eggsSet;
  if (batch.candlingDate?.trim()) data.candling_date = batch.candlingDate.trim();
  if (batch.candlingLoss != null) data.candling_loss = batch.candlingLoss;
  if (batch.hatchDate?.trim()) data.hatch_date = batch.hatchDate.trim();
  if (batch.fertilityPct != null) data.fertility_pct = batch.fertilityPct;
  if (batch.chicksHatched != null) data.chicks_hatched = batch.chicksHatched;
  if (batch.gradeA != null) data.grade_a = batch.gradeA;
  if (batch.gradeB != null) data.grade_b = batch.gradeB;
  if (batch.cullChicks != null) data.cull_chicks = batch.cullChicks;
  if (batch.remarks?.trim()) data.remarks = batch.remarks.trim();
  return data;
}

export function apiHatcheryBatchToLocal(batch: HatcheryBatch): LocalHatcheryBatch {
  const d = batch.data ?? {};
  const local: LocalHatcheryBatch = {
    id: batch.id,
    batchCode: batch.batch_code || String(d.batch_code ?? ""),
  };
  for (const [apiKey, localKey] of Object.entries(HATCHERY_KEY_MAP)) {
    if (apiKey === "batch_code") continue;
    const raw = d[apiKey];
    if (raw == null || raw === "") continue;
    if (
      localKey === "sourceFarm" ||
      localKey === "setDate" ||
      localKey === "candlingDate" ||
      localKey === "hatchDate" ||
      localKey === "remarks"
    ) {
      local[localKey] = String(raw);
    } else if (localKey === "eggsSet" || localKey === "candlingLoss" || localKey === "fertilityPct" || localKey === "chicksHatched" || localKey === "gradeA" || localKey === "gradeB" || localKey === "cullChicks") {
      const n = Number(raw);
      if (Number.isFinite(n)) local[localKey] = n;
    }
  }
  if (batch.batch_code && !local.batchCode) local.batchCode = batch.batch_code;
  return local;
}

/** Full flock record book for PDF (entry week through week 102; includes scaffold rows). */
export async function buildExportFlockBook(unit: FarmUnit): Promise<ShedFlockBook> {
  const dailyFallback = await listAllDailyRecords(unit.id);
  const fallbackBook = unitToFlockBook(unit, dailyFallback);
  if (!unit.hatch_date || unit.farm_type !== "layer") {
    return fallbackBook;
  }
  const startAge = recordBookStartAgeDay(unit);
  try {
    const recordBook = await fetchFullRecordBook(unit.farm_id, unit.id, startAge, RECORD_BOOK_CYCLE_DAYS);
    return flockBookFromRecordBook(recordBook, fallbackBook);
  } catch {
    return fallbackBook;
  }
}

/** Export full flock-book PDF for a shed (including while it is in Trash). */
export async function exportMitraUnitFlockRecord(unit: FarmUnit, farmName?: string | null): Promise<void> {
  const book = await buildExportFlockBook(unit);
  const farmLabel = farmName?.trim() || "Farm";
  const place = [unit.village_city, unit.district, unit.state].filter(Boolean).join(", ") || undefined;
  const uri = await generateFarmRecordPdf({
    farmName: farmLabel,
    shedName: unit.name,
    place,
    book,
  });
  await shareFarmRecordPdf(uri, {
    farmName: farmLabel,
    shedName: unit.name,
    dialogTitle: `${unit.name} record book`,
  });
}
