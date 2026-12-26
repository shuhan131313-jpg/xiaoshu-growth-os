import type { TimeBlockRecord } from "./db/db";

function normalizedMinute(value: number): number {
  return ((value % 1440) + 1440) % 1440;
}

function shiftedDate(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(year, month - 1, day + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** 苹果时钟的记录日从 03:00 开始，凌晨的实际自然日期要加一天。 */
export function summarizeMonthlySleep(records: TimeBlockRecord[], month: string): { earlySleepDays: number; earlyWakeDays: number } {
  const earlySleep = new Set<string>();
  const earlyWake = new Set<string>();
  for (const record of records) {
    if (record.kind !== "sleep" || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) continue;
    if (!Number.isFinite(record.startMinute) || !Number.isFinite(record.endMinute)) continue;
    const start = normalizedMinute(record.startMinute);
    const end = normalizedMinute(record.endMinute);
    if (start === end) continue;
    const startDayOffset = start < 180 ? 1 : 0;
    const startDate = shiftedDate(record.date, startDayOffset);
    const endDate = shiftedDate(record.date, startDayOffset + (end < start ? 1 : 0));

    // 晚间至凌晨 00:59 开始的夜间睡眠；午睡不计入“早睡”。
    if ((start >= 1080 || start < 60) && startDate.startsWith(month)) earlySleep.add(startDate);
    // 从晚间或凌晨开始、在 03:00—08:59 结束，才算一次“早起”。
    if ((start >= 1080 || start < 180) && end >= 180 && end < 540 && endDate.startsWith(month)) earlyWake.add(endDate);
  }
  return { earlySleepDays: earlySleep.size, earlyWakeDays: earlyWake.size };
}
