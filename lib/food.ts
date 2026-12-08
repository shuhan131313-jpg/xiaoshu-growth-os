import { db, type FoodRecord } from "./db/db";
import { createFoodRecordData, editFoodRecordData, sortFoodRecords } from "./food-rules";
import { estimateFoodCalories } from "./food-calorie";

export const FOOD_DAY_MARKERS = {
  protein: "蛋白质达标",
  water: "水达标",
} as const;

/** 饮食页顶部的补充记录。它们都直接落入 foodRecords 时间流，不另建数据表。 */
export const FOOD_SUPPLEMENT_MARKERS = {
  vitamin: "维生素",
  protein: "蛋白质",
  xiaoyao: "逍遥丸",
  shenling: "参苓白术",
} as const;

export type FoodSupplementField = keyof typeof FOOD_SUPPLEMENT_MARKERS;
export const FOOD_SUPPLEMENT_MAX: Record<FoodSupplementField, number> = {
  vitamin: 1,
  protein: 1,
  xiaoyao: 3,
  shenling: 3,
};

/** 旧版“蛋白质达标”记录也继续算作新的蛋白质一次完成。 */
export function foodSupplementFieldForContent(content: string): FoodSupplementField | null {
  if (content === FOOD_DAY_MARKERS.protein || content === FOOD_SUPPLEMENT_MARKERS.protein) return "protein";
  for (const field of Object.keys(FOOD_SUPPLEMENT_MARKERS) as FoodSupplementField[]) {
    if (content === FOOD_SUPPLEMENT_MARKERS[field]) return field;
  }
  return null;
}

export async function addFoodRecord(
  content: string,
  isUnplanned: boolean,
  now = Date.now()
): Promise<FoodRecord> {
  const record = createFoodRecordData(content, isUnplanned, now);
  const estimate = estimateFoodCalories(record.content);
  if (estimate.kcal != null) record.calorieEstimate = estimate.kcal;
  const id = await db.foodRecords.add(record);
  return { ...record, id };
}

export async function updateFoodRecord(
  id: number,
  content: string,
  isUnplanned: boolean,
  now = Date.now(),
  calorieManual?: number | null
): Promise<FoodRecord> {
  const existing = await db.foodRecords.get(id);
  if (!existing) throw new Error("找不到这条饮食记录");
  const updated = editFoodRecordData(existing, content, now);
  const estimate = estimateFoodCalories(updated.content);
  const nextManual = calorieManual === undefined ? existing.calorieManual : calorieManual ?? undefined;
  await db.foodRecords.update(id, {
    content: updated.content,
    isUnplanned,
    calorieEstimate: estimate.kcal ?? undefined,
    calorieManual: nextManual,
    updatedAt: updated.updatedAt,
  });
  return { ...existing, ...updated, id, isUnplanned, calorieEstimate: estimate.kcal ?? undefined, calorieManual: nextManual };
}

export async function deleteFoodRecord(id: number): Promise<void> {
  await db.foodRecords.delete(id);
}

export async function getFoodRecordsForDate(date: string): Promise<FoodRecord[]> {
  await migrateLegacyDayMarkers(date);
  const records = await db.foodRecords.where("date").equals(date).toArray();
  await ensureFoodCalorieEstimates(records);
  return sortFoodRecords(records);
}

export async function getAllFoodRecords(): Promise<FoodRecord[]> {
  const legacyRows = await db.settings.toArray();
  for (const row of legacyRows) {
    if (row.key.startsWith("food-day-status:")) {
      await migrateLegacyDayMarkers(row.key.slice("food-day-status:".length));
    }
  }
  const records = await db.foodRecords.toArray();
  await ensureFoodCalorieEstimates(records);
  return sortFoodRecords(records);
}

async function ensureFoodCalorieEstimates(records: FoodRecord[]): Promise<void> {
  await Promise.all(records.map(async (record) => {
    if (record.id == null || record.calorieManual != null || record.calorieEstimate != null) return;
    const estimate = estimateFoodCalories(record.content);
    if (estimate.kcal == null) return;
    await db.foodRecords.update(record.id, { calorieEstimate: estimate.kcal });
    record.calorieEstimate = estimate.kcal;
  }));
}

/** 将旧版按天布尔提醒安全转换为普通饮食记录，旧记录不重复生成。 */
export async function migrateLegacyDayMarkers(date: string): Promise<void> {
  const key = `food-day-status:${date}`;
  await db.transaction("rw", db.foodRecords, db.settings, async () => {
    const setting = await db.settings.where("key").equals(key).first();
    if (!setting?.value || typeof setting.value !== "object") return;
    const status = setting.value as { protein?: unknown; water?: unknown };
    const existing = await db.foodRecords.where("date").equals(date).toArray();
    const now = Date.now();
    const next = { protein: false, water: false };
    for (const field of ["protein", "water"] as const) {
      if (status[field] === true) {
        const content = FOOD_DAY_MARKERS[field];
        if (!existing.some((record) => record.content === content && !record.isUnplanned)) {
          const record = createFoodRecordData(content, false, now);
          const estimate = estimateFoodCalories(content);
          if (estimate.kcal != null) record.calorieEstimate = estimate.kcal;
          await db.foodRecords.add(record);
        }
      }
    }
    await db.settings.update(setting.id!, { value: next });
  });
}

export async function getFoodDayMarkerState(date: string): Promise<{ protein: boolean; water: boolean }> {
  await migrateLegacyDayMarkers(date);
  const records = await db.foodRecords.where("date").equals(date).toArray();
  return {
    protein: records.some((record) => record.content === FOOD_DAY_MARKERS.protein && !record.isUnplanned),
    water: records.some((record) => record.content === FOOD_DAY_MARKERS.water && !record.isUnplanned),
  };
}

export async function toggleFoodDayMarker(date: string, field: keyof typeof FOOD_DAY_MARKERS): Promise<FoodRecord | null> {
  await migrateLegacyDayMarkers(date);
  const content = FOOD_DAY_MARKERS[field];
  return db.transaction("rw", db.foodRecords, async () => {
    const existing = (await db.foodRecords.where("date").equals(date).toArray())
      .find((record) => record.content === content && !record.isUnplanned);
    if (existing?.id != null) {
      await db.foodRecords.delete(existing.id);
      return null;
    }
    const now = Date.now();
    const record = createFoodRecordData(content, false, now);
    const estimate = estimateFoodCalories(content);
    if (estimate.kcal != null) record.calorieEstimate = estimate.kcal;
    const id = await db.foodRecords.add(record);
    return { ...record, id };
  });
}

export async function getFoodSupplementCounts(date: string): Promise<Record<FoodSupplementField, number>> {
  const records = await db.foodRecords.where("date").equals(date).toArray();
  const counts: Record<FoodSupplementField, number> = { vitamin: 0, protein: 0, xiaoyao: 0, shenling: 0 };
  for (const record of records) {
    if (record.isUnplanned) continue;
    const field = foodSupplementFieldForContent(record.content);
    if (field) counts[field] += 1;
  }
  return counts;
}

/** 每次点击新增一条普通时间流记录；上限由按钮类型决定，避免重复超额。 */
export async function addFoodSupplementRecord(date: string, field: FoodSupplementField, now = Date.now()): Promise<FoodRecord | null> {
  const content = FOOD_SUPPLEMENT_MARKERS[field];
  return db.transaction("rw", db.foodRecords, async () => {
    const records = await db.foodRecords.where("date").equals(date).toArray();
    const count = records.filter((record) => !record.isUnplanned && foodSupplementFieldForContent(record.content) === field).length;
    if (count >= FOOD_SUPPLEMENT_MAX[field]) return null;
    const record = createFoodRecordData(content, false, now);
    if (record.date !== date) record.date = date;
    const id = await db.foodRecords.add(record);
    return { ...record, id };
  });
}
