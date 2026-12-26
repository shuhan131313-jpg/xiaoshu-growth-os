import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("../lib/sleep-summary.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2020 },
}).outputText;
const { summarizeMonthlySleep } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

const records = [
  { date: "2026-12-30", kind: "sleep", startMinute: 30, endMinute: 480 },
  { date: "2026-12-31", kind: "sleep", startMinute: 1380, endMinute: 480 },
  { date: "2026-12-31", kind: "sleep", startMinute: 1320, endMinute: 1410 },
  { date: "2026-12-20", kind: "sleep", startMinute: 780, endMinute: 840 },
  { date: "2026-12-19", kind: "sleep", startMinute: 60, endMinute: 540 },
  { date: "2026-12-18", kind: "meal", startMinute: 1320, endMinute: 480 },
];

assert.deepEqual(summarizeMonthlySleep(records, "2026-12"), { earlySleepDays: 1, earlyWakeDays: 1 });
assert.deepEqual(summarizeMonthlySleep(records, "2027-01"), { earlySleepDays: 0, earlyWakeDays: 1 });
assert.deepEqual(summarizeMonthlySleep([], "2026-12"), { earlySleepDays: 0, earlyWakeDays: 0 });
console.log("苹果时钟早睡早起跨午夜、跨月、去重和边界测试通过：3 项");
