"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Circle,
  Dumbbell,
  Flame,
  Heart,
  PenLine,
  Utensils,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { todayKey, greeting, weekdayCN } from "@/lib/utils";
import { getTodayTaskMap, getHeatmap, setTodayTask } from "@/lib/summary";
import { repos } from "@/lib/db/repo";
import type { DailyMainRecord, WeightRecord } from "@/lib/db/db";
import { getDailyMain } from "@/lib/mainline";
import { MainlineSheet } from "@/components/mainline/mainline-sheet";
import { AppleClockIcon } from "@/components/time/apple-clock";
import { activityDayKey } from "@/lib/time-blocks";
import {
  daysUntil,
  fixedStageDates,
  getWeightGoalSettings,
  highestWeightJin,
  latestWeight,
  saveWeightGoalSettings,
  type WeightGoalSettings,
  validWeightRecordsSince,
  weightProgress,
  WEIGHT_GOAL_STAGE_JIN,
} from "@/lib/weight-goal";

const PROGRESS_KEYS = ["exercise", "reading", "research", "gratitude", "food", "account"] as const;
type ProgressKey = (typeof PROGRESS_KEYS)[number];
const AUTO_KEYS = new Set<ProgressKey>(["exercise", "research", "gratitude", "food", "account"]);
type WorkSegment = { kind: "focus" | "exercise"; duration: number; createdAt: number };

const MODULES: Record<ProgressKey, {
  label: string;
  href: string;
  icon: typeof Dumbbell;
}> = {
  exercise: { label: "运动", href: "/exercise", icon: Dumbbell },
  reading: { label: "阅读", href: "/reading", icon: BookOpen },
  research: { label: "专注", href: "/research", icon: PenLine },
  gratitude: { label: "好运来", href: "/gratitude", icon: Heart },
  food: { label: "饮食记录", href: "/food", icon: Utensils },
  account: { label: "记账", href: "/account", icon: Wallet },
};

function TreeMascot({ stage, emphasized }: { stage: number; emphasized?: boolean }) {
  const backgroundPosition = `${Math.min(stage, 3) * 33.333333}% center`;
  return (
    <span
      className="h-14 w-14 shrink-0 bg-contain bg-no-repeat"
      style={{
        backgroundImage: "url(/weight-goal-mascots.png?v=b45bbce)",
        backgroundSize: "400% 100%",
        backgroundPosition,
        transform: emphasized ? "scale(1.1) scaleX(0.8)" : "scaleX(0.88)",
      }}
      aria-hidden="true"
    />
  );
}

type HabitDay = { date: string; status: Record<ProgressKey, boolean>; workMinutes: number };

function WeightGoalCard({ settings, records }: { settings: WeightGoalSettings | null; records: WeightRecord[] }) {
  const trackedRecords = settings ? validWeightRecordsSince(records, settings.startDate) : [];
  const current = latestWeight(trackedRecords);
  const currentJin = current ? current.value * 2 : null;
  const startJin = settings ? highestWeightJin(records, settings.startDate) : null;
  const progress = weightProgress(startJin, currentJin);
  const dates = settings ? fixedStageDates(settings) : [];
  const stagePositions = startJin == null || startJin <= 95 ? [0, 100, 100, 100] : [0, ...WEIGHT_GOAL_STAGE_JIN.map((weight) => Math.min(100, Math.max(0, ((startJin - weight) / (startJin - 95)) * 100)))];
  const activeStage = currentJin == null ? -1 : currentJin <= 95 ? 3 : currentJin <= 100 ? 2 : currentJin <= 105 ? 1 : 0;
  const currentTargetStage = activeStage >= 0 && activeStage < 3 ? activeStage + 1 : -1;
  const stageLabels = startJin == null ? ["尚未记录", "105 斤", "100 斤", "95 斤"] : [`${startJin.toFixed(1)} 斤`, "105 斤", "100 斤", "95 斤"];
  const statuses = stageLabels.map((_, index) => {
    if (index === 0) return "起点";
    if (activeStage >= index) return "已达成";
    if (index === 3) return "";
    if (!dates[index - 1]) return "待开始";
    const countdown = `还剩 ${daysUntil(dates[index - 1])} 天`;
    // 只在当前正在进行的这一段显示百分比；未来阶段只显示倒计时。
    if (index !== currentTargetStage || currentJin == null) return countdown;
    const target = WEIGHT_GOAL_STAGE_JIN[index - 1];
    const segmentStart = index === 1 ? startJin : WEIGHT_GOAL_STAGE_JIN[index - 2];
    const stageProgress = segmentStart != null && segmentStart > target
      ? Math.min(100, Math.max(0, Math.round(((segmentStart - currentJin) / (segmentStart - target)) * 100)))
      : 0;
    return `${countdown}/${stageProgress}%`;
  });
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink-soft">体重目标</p>
        <p className="tabular text-sm font-medium text-ink">{currentJin == null ? "尚未记录体重" : `${currentJin.toFixed(1)} 斤 / 95 斤`}</p>
      </div>
      <div className="grid grid-cols-4 items-end gap-1">
        {stageLabels.map((label, index) => (
          <div key={label} className={`flex min-w-0 flex-col items-center rounded-xl text-center ${index === currentTargetStage ? "bg-[#FFF1B8]" : ""} ${index === currentTargetStage || (activeStage === 3 && index === 3) ? "text-primary" : "text-ink-soft"}`}>
            <TreeMascot stage={index} emphasized={index === currentTargetStage || (activeStage === 3 && index === 3)} />
            <span className="tabular text-[11px] font-medium">{label}</span>
            <span className="truncate text-[10px] text-ink-faint">{statuses[index]}</span>
          </div>
        ))}
      </div>
      <div className="relative mt-1 h-3">
        <div className="absolute inset-x-0 top-1 h-2 rounded-full bg-line" />
        <div className="absolute left-0 top-1 h-2 rounded-full bg-primary transition-[width] duration-300" style={{ width: `${progress}%` }} />
        {stagePositions.map((position, index) => <span key={`${position}-${index}`} className="absolute top-0 h-4 w-px bg-[#AAB7C3]" style={{ left: `${position}%` }} />)}
        <span className="absolute top-0 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-white bg-primary shadow-sm" style={{ left: `${progress}%` }} />
      </div>
      {currentJin != null && <p className="text-right text-xs text-ink-faint">{Math.round(progress)}%</p>}
    </div>
  );
}

export default function TodayPage() {
  const date = useMemo(() => todayKey(), []);
  const [taskMap, setTaskMap] = useState<Record<string, boolean>>({});
  const [duration, setDuration] = useState(0);
  const [workSegments, setWorkSegments] = useState<WorkSegment[]>([]);
  const [weightRecords, setWeightRecords] = useState<WeightRecord[]>([]);
  const [weightGoalSettings, setWeightGoalSettings] = useState<WeightGoalSettings | null>(null);
  const [habitDays, setHabitDays] = useState<HabitDay[]>([]);
  const [exCount, setExCount] = useState(0);
  const [rsCount, setRsCount] = useState(0);
  const [gratitudeCount, setGratitudeCount] = useState(0);
  const [accountCount, setAccountCount] = useState(0);
  const [ready, setReady] = useState(false);
  const [mainline, setMainline] = useState<DailyMainRecord>();
  const [mainlineOpen, setMainlineOpen] = useState(false);
  const [foodSummary, setFoodSummary] = useState({ total: 0, unplanned: 0 });

  async function load() {
    const workDate = activityDayKey();
    const [map, heatmap, exerciseAll, researchAll, gratitude, dailyMain, foodRecords, accountRecords, weights, rawGoalSettings] = await Promise.all([
      getTodayTaskMap(date),
      getHeatmap(7),
      repos.exercise.all(),
      repos.research.all(),
      repos.gratitude.whereDate(date),
      getDailyMain(date),
      repos.foodRecords.whereDate(date),
      repos.account.whereDate(date),
      repos.weight.all(),
      getWeightGoalSettings(date),
    ]);
    const belongsToWorkDay = (record: { date: string; createdAt: number }, day: string) =>
      Number.isFinite(record.createdAt)
        ? activityDayKey(new Date(record.createdAt)) === day
        : record.date === day;
    const exercise = exerciseAll.filter((record) => belongsToWorkDay(record, workDate));
    const research = researchAll.filter((record) => belongsToWorkDay(record, workDate));
    const trackedStartWeight = highestWeightJin(weights, rawGoalSettings.startDate);
    const goalSettings = rawGoalSettings.startWeightJin !== trackedStartWeight
      ? { ...rawGoalSettings, startWeightJin: trackedStartWeight ?? undefined }
      : rawGoalSettings;
    if (goalSettings !== rawGoalSettings) await saveWeightGoalSettings(goalSettings);
    const segments: WorkSegment[] = [
      ...exercise
        .filter((record) => Number(record.duration) > 0)
        .map((record) => ({ kind: "exercise" as const, duration: Number(record.duration), createdAt: record.createdAt })),
      ...research
        .filter((record) => Number(record.duration) > 0)
        .map((record) => ({ kind: "focus" as const, duration: Number(record.duration), createdAt: record.createdAt })),
    ].sort((a, b) => a.createdAt - b.createdAt);
    setTaskMap(map);
    setDuration(segments.reduce((sum, segment) => sum + segment.duration, 0));
    setWorkSegments(segments);
    const habitStatus = await Promise.all(heatmap.map(async ({ date: day }) => {
      const [tasks, gratitudeRows, foodRows, accountRows] = await Promise.all([
        getTodayTaskMap(day),
        repos.gratitude.whereDate(day),
        repos.foodRecords.whereDate(day),
        repos.account.whereDate(day),
      ]);
      const exerciseRows = exerciseAll.filter((record) => belongsToWorkDay(record, day));
      const researchRows = researchAll.filter((record) => belongsToWorkDay(record, day));
      return {
        date: day,
        status: {
          exercise: exerciseRows.length > 0,
          reading: !!tasks.reading,
          research: researchRows.length > 0,
          gratitude: gratitudeRows.length > 0,
          food: foodRows.length > 0,
          account: accountRows.length > 0,
        },
        workMinutes: exerciseRows.reduce((sum, row) => sum + Math.max(0, Number(row.duration) || 0), 0)
          + researchRows.reduce((sum, row) => sum + Math.max(0, Number(row.duration) || 0), 0),
      } satisfies HabitDay;
    }));
    setHabitDays(habitStatus);
    setExCount(exercise.length);
    setRsCount(research.length);
    setGratitudeCount(gratitude.length);
    setMainline(dailyMain);
    setFoodSummary({
      total: foodRecords.length,
      unplanned: foodRecords.filter((record) => record.isUnplanned).length,
    });
    setAccountCount(accountRecords.length);
    setWeightRecords(weights);
    setWeightGoalSettings(goalSettings);
    setReady(true);
  }

  useEffect(() => {
    load();
    const onWeightUpdated = () => void load();
    window.addEventListener("weight-records-updated", onWeightUpdated);
    window.addEventListener("weight-goal-updated", onWeightUpdated);
    return () => {
      window.removeEventListener("weight-records-updated", onWeightUpdated);
      window.removeEventListener("weight-goal-updated", onWeightUpdated);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggleReading(done: boolean) {
    const next = !done;
    setTaskMap((current) => ({ ...current, reading: next }));
    await setTodayTask(date, "reading", next);
  }

  const now = new Date();
  const moduleStatus: Record<ProgressKey, boolean> = {
    exercise: exCount > 0,
    reading: !!taskMap.reading,
    research: rsCount > 0,
    gratitude: gratitudeCount > 0,
    food: foodSummary.total > 0,
    account: accountCount > 0,
  };
  const workPercent = Math.min(100, Math.round((duration / 360) * 100));
  let segmentOffset = 0;

  return (
    <div className="space-y-8">
      <header className="pt-1">
        <p className="tabular text-sm tracking-wide text-ink-faint">
          {now.getMonth() + 1}.{now.getDate()} · {weekdayCN(now)}
        </p>
        <h1 className="mt-2 text-[32px] font-semibold tracking-[-0.035em] text-ink">
          {greeting(now)}，树。
        </h1>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setMainlineOpen(true)}
            className="flex min-w-0 items-center justify-between border-y border-line py-3 text-left"
          >
            <span className="min-w-0">
              <span className="block text-[10px] font-medium uppercase tracking-[0.16em] text-ink-faint">
                Today&apos;s Main
              </span>
              {mainline ? (
                <>
                  <span className="mt-1 block truncate text-base font-semibold text-ink">{mainline.category}</span>
                  {mainline.note && <span className="mt-0.5 block truncate text-xs text-ink-soft">{mainline.note}</span>}
                </>
              ) : (
                <span className="mt-1 block truncate text-sm font-medium text-ink">今天的主线是什么？</span>
              )}
            </span>
            <span className="ml-2 flex shrink-0 items-center text-xs text-primary">
              <ChevronRight className="h-4 w-4" />
            </span>
          </button>
          <Link href="/time" className="flex min-w-0 items-center justify-between border-y border-line py-3 text-left transition hover:bg-[#F2F2F0]">
            <span>
              <span className="block text-[10px] font-medium uppercase tracking-[0.16em] text-ink-faint">24 Hours</span>
              <span className="mt-1 block text-sm font-medium text-ink">时间记录</span>
            </span>
            <AppleClockIcon />
          </Link>
        </div>
      </header>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink">今日进度</h2>
          <span className="text-xs text-ink-faint">阅读可手动标记完成</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {PROGRESS_KEYS.map((key) => {
            const module = MODULES[key];
            const done = moduleStatus[key];
            const auto = AUTO_KEYS.has(key);
            const Icon = module.icon;
            return (
              <div key={key} className={`flex min-h-[92px] flex-col rounded-lg border px-2.5 py-2.5 ${done ? "border-[#E8D89A] bg-[#FFF6D6]" : "border-line bg-[#F2F2F0]"}`}>
                <Link href={module.href} className="flex flex-1 flex-col">
                  <div className="flex items-center justify-between">
                    <Icon className={done ? "h-4 w-4 text-[#B18400]" : "h-4 w-4 text-ink-faint"} strokeWidth={1.8} />
                    {done ? <CheckCircle2 className="h-4 w-4 text-[#B18400]" /> : <Circle className="h-4 w-4 text-ink-faint" strokeWidth={1.4} />}
                  </div>
                  <p className="mt-2 text-xs font-medium leading-tight text-ink">{module.label}</p>
                </Link>
                {auto ? (
                  <span className={`mt-1 text-[10px] ${done ? "text-[#9A7600]" : "text-ink-faint"}`}>
                    {done ? "已完成" : "未记录"}
                  </span>
                ) : (
                  <button type="button" onClick={() => toggleReading(done)} className={`mt-1 w-full text-left text-[10px] ${done ? "text-[#9A7600]" : "text-primary"}`}>
                    {done ? "已完成 · 取消" : "标记完成"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <Link href="/exercise#weight-record" className="block rounded-xl transition hover:bg-[#E7EDF2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
        <Card className="border-0 bg-[#EDF1F5] shadow-none">
          <CardContent>
            <WeightGoalCard settings={weightGoalSettings} records={weightRecords} />
          </CardContent>
        </Card>
      </Link>

      <Link href="/research#focus-entry" className="block rounded-xl transition hover:bg-[#E7EDF2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
        <Card className="border-0 bg-[#EDF1F5] shadow-none">
          <CardContent>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-primary">
                <Flame className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm text-ink-soft">今日工作</p>
                <p className="tabular text-2xl font-semibold text-ink">
                  {duration}<span className="text-sm font-normal text-ink-faint"> 分钟</span>
                </p>
              </div>
            </div>
            <div className="text-right text-xs text-ink-faint">
              <p>目标 6 小时</p>
              <p>{workPercent}%</p>
            </div>
          </div>
          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-line" aria-label="今日工作进度">
            <div className="relative h-full w-full">
              {workSegments.map((segment, index) => {
                const start = segmentOffset;
                segmentOffset += segment.duration;
                const visibleDuration = Math.max(0, Math.min(segment.duration, 360 - start));
                if (visibleDuration <= 0) return null;
                return (
                  <span
                    key={`${segment.kind}-${segment.createdAt}-${index}`}
                    className="absolute inset-y-0 border-r border-[#EDF1F5] last:border-r-0"
                    style={{
                      left: `${(start / 360) * 100}%`,
                      width: `${(visibleDuration / 360) * 100}%`,
                      backgroundColor: segment.kind === "focus" ? "#38506B" : "#9AAEC2",
                    }}
                  />
                );
              })}
            </div>
          </div>
          </CardContent>
        </Card>
      </Link>

      <Card>
        <CardContent>
          <p className="mb-3 text-sm font-medium text-primary">近 7 天习惯</p>
          <div className="flex justify-between gap-2">
            {habitDays.map((item) => {
              const completedCount = PROGRESS_KEYS.filter((key) => item.status[key]).length;
              return (
              <div key={item.date} className="flex flex-1 flex-col items-center gap-1.5">
                <span
                  className="block h-0.5 w-full overflow-hidden rounded-full bg-line/60"
                  aria-label={`${item.date} 工作时长 ${item.workMinutes} 分钟`}
                >
                  <span
                    className="block h-full rounded-full bg-primary/75"
                    style={{ width: `${Math.min(100, Math.max(0, (item.workMinutes / 360) * 100))}%` }}
                  />
                </span>
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.25 }}
                  className="grid h-10 w-full grid-cols-3 grid-rows-2 gap-0.5 rounded-xl bg-[#F2F2F0] p-1"
                  title={`${item.date}：${completedCount} 项`}
                >
                  {PROGRESS_KEYS.map((key) => (
                    <span
                      key={key}
                      aria-label={`${MODULES[key].label}${item.status[key] ? "已完成" : "未完成"}`}
                      className={`rounded-[3px] border ${item.status[key] ? "border-[#E8D89A] bg-[#FFF6D6]" : "border-[#E3E4E1] bg-[#E2E5EC]"}`}
                    />
                  ))}
                </motion.div>
                <span className="text-[10px] text-ink-faint">{Number(item.date.slice(5, 7))}/{item.date.slice(8)}</span>
              </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {!ready && <p className="py-6 text-center text-sm text-ink-faint">加载中…</p>}

      <MainlineSheet
        open={mainlineOpen}
        date={date}
        existing={mainline}
        onClose={() => setMainlineOpen(false)}
        onSaved={setMainline}
      />
    </div>
  );
}
