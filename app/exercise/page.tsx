"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Dumbbell, Scale, Check, Trash2, Pencil } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Sheet } from "@/components/common/sheet";
import { FoldList } from "@/components/common/fold-list";
import { PageHeader } from "@/components/common/page-header";
import { repos } from "@/lib/db/repo";
import { db } from "@/lib/db/db";
import type { ExerciseRecord, WeightRecord, BowelRecord } from "@/lib/db/db";
import { todayKey } from "@/lib/utils";
import { bumpGrowthStep } from "@/lib/growth";
import { setTodayTask } from "@/lib/summary";
import {
  filterRecordsByLocalDayRange,
  type WeightTimeRange,
} from "@/lib/weight-range";
import { fixedStageDates, getWeightGoalSettings, saveWeightGoalSettings } from "@/lib/weight-goal";
import { inferredTimeRange } from "@/lib/time-blocks";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
const jin = (kg: number) => (kg * 2).toFixed(1);

/**
 * 极简体重折线图：仅 XY 细轴，无网格、无大量刻度。
 * - X 轴：只展示「有体重记录」的日期（按记录索引等距排布）。
 * - Y 轴：按数据自动范围（min/max + 15% 留白），仅标注极值。
 * - 柔和蓝折线 + 描点，显示当日体重。
 */
function WeightChart({ data }: { data: WeightRecord[] }) {
  if (data.length === 0) return null;
  const pts = [...data].sort((a, b) => a.date.localeCompare(b.date));
  const W = 340;
  const H = 168;
  const padL = 30;
  const padR = 12;
  const padT = 14;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const xs = (i: number) =>
    pts.length === 1 ? padL + plotW / 2 : padL + (plotW * i) / (pts.length - 1);
  const vals = pts.map((p) => p.value * 2);
  const dataMin = Math.min(...vals);
  const dataMax = Math.max(...vals);
  let lo = dataMin;
  let hi = dataMax;
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  } else {
    const p = (hi - lo) * 0.15;
    lo -= p;
    hi += p;
  }
  const ys = (v: number) => padT + plotH * (1 - (v - lo) / (hi - lo));
  const d = pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${xs(i).toFixed(1)} ${ys(p.value * 2).toFixed(1)}`)
    .join(" ");
  const axis = "#C9CED6";
  const label = "#666666";
  const blue = "#1A3F90";
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      style={{ height: 168 }}
      role="img"
      aria-label="体重趋势折线图，单位斤"
    >
      {/* 坐标轴（仅细线） */}
      <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke={axis} strokeWidth={1} />
      <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} stroke={axis} strokeWidth={1} />
      {/* Y 轴极值标签（不堆砌刻度） */}
      <text x={padL - 5} y={ys(dataMax) + 3} textAnchor="end" fontSize={9} fill={label}>
        {dataMax.toFixed(1)}
      </text>
      <text x={padL - 5} y={ys(dataMin) + 3} textAnchor="end" fontSize={9} fill={label}>
        {dataMin.toFixed(1)}
      </text>
      {/* 折线 */}
      <path d={d} fill="none" stroke={blue} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {/* 描点：当日体重 */}
      {pts.map((p, i) => (
        <circle key={p.id ?? i} cx={xs(i)} cy={ys(p.value * 2)} r={3} fill={blue} />
      ))}
      {/* X 轴：仅展示有记录的日期 */}
      {pts.map((p, i) => (
        <text
          key={`x${p.id ?? i}`}
          x={xs(i)}
          y={H - 6}
          textAnchor="middle"
          fontSize={8.5}
          fill={label}
        >
          {p.date.slice(5)}
        </text>
      ))}
    </svg>
  );
}

export default function ExercisePage() {
  const today = useMemo(() => new Date(), []);
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth()); // 0-11
  const [exerciseDates, setExerciseDates] = useState<Record<string, boolean>>({});
  const [bowelDates, setBowelDates] = useState<Record<string, boolean>>({});
  const [periodDates, setPeriodDates] = useState<Record<string, boolean>>({});
  const [sheetDate, setSheetDate] = useState<string | null>(null);
  const [editing, setEditing] = useState<ExerciseRecord | null>(null);
  const [project, setProject] = useState("");
  const [checkInProject, setCheckInProject] = useState("");
  const [duration, setDuration] = useState("");
  const [note, setNote] = useState("");

  // 全部运动历史（可编辑 / 删除）
  const [history, setHistory] = useState<ExerciseRecord[]>([]);

  // 体重 / 排便 简易记录
  const [weightInput, setWeightInput] = useState("");
  const [weights, setWeights] = useState<WeightRecord[]>([]); // 最新在前
  const [goalTargetDate, setGoalTargetDate] = useState("");
  const [goal105Date, setGoal105Date] = useState("");
  const [goal100Date, setGoal100Date] = useState("");
  const [weightRange, setWeightRange] = useState<WeightTimeRange>(7);
  const chartWeights = useMemo(
    () => filterRecordsByLocalDayRange(weights, weightRange, today),
    [weights, weightRange, today]
  );
  const calendarWeights = useMemo(() => {
    // 按日期比较全部历史，跨月及未记录的日期不打断比较。
    // 同一天若有多条旧记录，只展示最后保存的一条，不改动原始数据。
    const daily = new Map<string, WeightRecord>();
    const sorted = [...weights].sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.createdAt - b.createdAt ||
        (a.id ?? 0) - (b.id ?? 0)
    );
    for (const record of sorted) {
      if (Number.isFinite(record.value)) daily.set(record.date, record);
    }
    const result: Record<string, { value: number; trend: "first" | "same" | "up" | "down" }> = {};
    let previous: number | undefined;
    for (const record of daily.values()) {
      const trend = previous == null
        ? "first"
        : record.value > previous
        ? "up"
        : record.value < previous
        ? "down"
        : "same";
      result[record.date] = { value: record.value, trend };
      previous = record.value;
    }
    return result;
  }, [weights]);
  const [bowelDoneToday, setBowelDoneToday] = useState(false);
  const [bowelLog, setBowelLog] = useState<BowelRecord[]>([]); // 最新在前
  const exerciseSavingRef = useRef(false);
  const exerciseEditSavingRef = useRef(false);
  const weightSavingRef = useRef(false);
  const bowelSavingRef = useRef(false);

  // 日历日期详情（页内内联展开，只读极简文字，不弹窗）
  const [detailDate, setDetailDate] = useState<string | null>(null);
  const [detailExercise, setDetailExercise] = useState<ExerciseRecord[]>([]);
  const [detailBowel, setDetailBowel] = useState(false);
  const [detailWeight, setDetailWeight] = useState<number | null>(null);

  const calPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  const monthlyWeightValues = useMemo(
    () => weights
      .filter((record) => record.date.startsWith(calPrefix) && Number.isFinite(record.value) && record.value > 0)
      .map((record) => record.value),
    [weights, calPrefix]
  );
  const monthlyWeightMax = monthlyWeightValues.length > 0 ? Math.max(...monthlyWeightValues) : null;
  const monthlyWeightMin = monthlyWeightValues.length > 0 ? Math.min(...monthlyWeightValues) : null;
  const monthlyExerciseCount = useMemo(
    () => history.filter((record) => record.date.startsWith(calPrefix)).length,
    [history, calPrefix]
  );

  async function loadMonth() {
    const [exAll, bwAll, periodAll] = await Promise.all([
      db.exercise.toArray(),
      repos.bowel.all(),
      repos.period.all(),
    ]);
    const ex: Record<string, boolean> = {};
    const bw: Record<string, boolean> = {};
    const period: Record<string, boolean> = {};
    for (const r of exAll) {
      if (r.date.startsWith(calPrefix)) ex[r.date] = true;
    }
    for (const b of bwAll) {
      if (b.date.startsWith(calPrefix)) bw[b.date] = true;
    }
    for (const p of periodAll) {
      if (p.date.startsWith(calPrefix)) period[p.date] = true;
    }
    setExerciseDates(ex);
    setBowelDates(bw);
    setPeriodDates(period);
  }

  async function togglePeriod(date: string) {
    const existing = await repos.period.whereDate(date);
    if (existing.length > 0) {
      await Promise.all(existing.map((record) => record.id == null ? Promise.resolve() : repos.period.delete(record.id)));
    } else {
      await repos.period.add({ date, createdAt: Date.now() });
    }
    await loadMonth();
  }

  async function loadAll() {
    const all = await db.exercise.toArray();
    setHistory(all.sort((a, b) => b.createdAt - a.createdAt));
  }

  useEffect(() => {
    loadMonth();
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month]);

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadHealth() {
    const [wAll, bAll, goalSettings] = await Promise.all([
      repos.weight.all(),
      repos.bowel.all(),
      getWeightGoalSettings(todayKey()),
    ]);
    const wSorted = wAll.sort((a, b) => b.date.localeCompare(a.date));
    setWeights(wSorted);
    setGoalTargetDate(goalSettings.targetDate);
    const [stage105, stage100] = fixedStageDates(goalSettings);
    setGoal105Date(stage105);
    setGoal100Date(stage100);
    const todayW = wSorted.find((w) => w.date === todayKey());
    if (todayW) {
      setWeightInput(String(todayW.value));
    } else {
      setWeightInput("");
    }
    const bSorted = bAll.sort((a, b) => b.date.localeCompare(a.date));
    setBowelLog(bSorted);
    const todayB = bSorted.find((b) => b.date === todayKey());
    setBowelDoneToday(!!todayB);
  }

  async function updateGoalDate(stage: 105 | 100 | 95, value: string) {
    if (!value) return;
    const settings = await getWeightGoalSettings(todayKey());
    if (value < settings.startDate) return;
    const patch = stage === 105 ? { stage105Date: value } : stage === 100 ? { stage100Date: value } : { targetDate: value };
    await saveWeightGoalSettings({ ...settings, ...patch });
    window.dispatchEvent(new Event("weight-goal-updated"));
  }

  useEffect(() => {
    loadHealth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveWeight() {
    const v = Number(weightInput);
    if (!weightInput.trim() || isNaN(v) || v <= 0 || weightSavingRef.current) return;
    weightSavingRef.current = true;
    try {
      const existing = await repos.weight.whereDate(todayKey());
      if (existing.length > 0) {
        await repos.weight.update(existing[0].id!, {
          value: v,
          createdAt: Date.now(),
        });
      } else {
        await repos.weight.add({
          date: todayKey(),
          value: v,
          createdAt: Date.now(),
        });
      }
      await loadHealth();
      window.dispatchEvent(new Event("weight-records-updated"));
    } finally {
      weightSavingRef.current = false;
    }
  }

  async function deleteWeight(id?: number) {
    if (id == null) return;
    await repos.weight.delete(id);
    await loadHealth();
    window.dispatchEvent(new Event("weight-records-updated"));
  }

  async function toggleBowel() {
    if (bowelSavingRef.current) return;
    bowelSavingRef.current = true;
    try {
      // 快捷打卡是幂等的：当天已经有记录时不重复新增，也不误删已有记录。
      if (!bowelDoneToday) {
        await repos.bowel.add({
          date: todayKey(),
          createdAt: Date.now(),
        });
      }
      await loadHealth();
    } finally {
      bowelSavingRef.current = false;
    }
  }

  async function deleteBowel(id?: number) {
    if (id == null) return;
    await repos.bowel.delete(id);
    await loadHealth();
  }

  async function openDetail(date: string) {
    const [ex, bw, w] = await Promise.all([
      repos.exercise.whereDate(date),
      repos.bowel.whereDate(date),
      repos.weight.whereDate(date),
    ]);
    setDetailExercise(ex);
    setDetailBowel(bw.length > 0);
    setDetailWeight(w.length > 0 ? w[0].value : null);
    setDetailDate(date);
  }

  function startEdit(r: ExerciseRecord) {
    setEditing(r);
    setSheetDate(r.date);
    setProject(r.project);
    setDuration(String(r.duration));
    setNote(r.note || "");
  }

  function cancelEdit() {
    setEditing(null);
    setSheetDate(null);
    setProject("");
    setDuration("");
    setNote("");
  }

  async function saveExercise() {
    if (!checkInProject || !duration || exerciseSavingRef.current) return;
    exerciseSavingRef.current = true;
    try {
      await repos.exercise.add({
        date: todayKey(),
        project: checkInProject,
        duration: Number(duration) || 0,
        createdAt: Date.now(),
      });
      await setTodayTask(todayKey(), "exercise", true);
      await bumpGrowthStep();
      setCheckInProject("");
      setDuration("");
      await Promise.all([loadMonth(), loadAll()]);
    } finally {
      exerciseSavingRef.current = false;
    }
  }

  async function saveEdit() {
    if (!editing?.id || !project.trim() || !duration || exerciseEditSavingRef.current) return;
    exerciseEditSavingRef.current = true;
    try {
      await repos.exercise.update(editing.id, {
        project: project.trim(),
        duration: Number(duration) || 0,
        note: note.trim() || undefined,
      });
      cancelEdit();
      await Promise.all([loadMonth(), loadAll()]);
    } finally {
      exerciseEditSavingRef.current = false;
    }
  }

  async function remove(id?: number) {
    if (id == null) return;
    if (editing?.id === id) cancelEdit();
    await repos.exercise.delete(id);
    loadMonth();
    loadAll();
  }

  // 月历格子
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  function shiftMonth(delta: number) {
    let m = month + delta;
    let y = year;
    if (m < 0) {
      m = 11;
      y--;
    } else if (m > 11) {
      m = 0;
      y++;
    }
    setMonth(m);
    setYear(y);
  }

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={() => void toggleBowel()}
        disabled={bowelDoneToday || bowelSavingRef.current}
        aria-label={bowelDoneToday ? "今日已记录排便" : "记录今日排便"}
        aria-pressed={bowelDoneToday}
        title={bowelDoneToday ? "今日已记录排便" : "记录今日排便"}
        className={`fixed right-4 top-3 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-xl shadow-card transition hover:scale-105 disabled:cursor-default disabled:opacity-60 ${
          bowelDoneToday ? "ring-2 ring-primary/20" : ""
        }`}
      >
        <span aria-hidden="true">💩</span>
      </button>
      <PageHeader title="运动" desc="记录每一次流汗，看见坚持的形状" />

      <div className="grid grid-cols-3 divide-x divide-line border-y border-line py-2.5 text-center">
        <div>
          <p className="text-[11px] text-ink-faint">最高</p>
          <p className="tabular text-sm font-semibold text-ink">
            {monthlyWeightMax == null ? "—" : `${jin(monthlyWeightMax)} 斤`}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-ink-faint">最低</p>
          <p className="tabular text-sm font-semibold text-ink">
            {monthlyWeightMin == null ? "—" : `${jin(monthlyWeightMin)} 斤`}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-ink-faint">运动次数</p>
          <p className="tabular text-sm font-semibold text-ink">{monthlyExerciseCount} 次</p>
        </div>
      </div>

      {/* 月历 */}
      <Card className="rounded-xl border border-line bg-card p-3 shadow-card">
        <CardContent>
          <div className="mb-1 flex items-center justify-between">
            <button
              onClick={() => shiftMonth(-1)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-ink-soft hover:bg-line/50"
              aria-label="上个月"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <p className="text-sm font-medium text-ink">{calPrefix}</p>
            <button
              onClick={() => shiftMonth(1)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-ink-soft hover:bg-line/50"
              aria-label="下个月"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-[10px] text-ink-faint">
            {WEEK.map((w) => (
              <div key={w} className="py-0.5">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-x-0.5">
            {cells.map((d, i) => {
              if (d == null) return <div key={`e${i}`} />;
              const date = `${calPrefix}-${String(d).padStart(2, "0")}`;
              const exDone = !!exerciseDates[date];
              const bwDone = !!bowelDates[date];
              const periodDone = !!periodDates[date];
              const weight = calendarWeights[date];
              const isToday = date === todayKey();
              const isActive = date === detailDate;
              return (
                <button
                  key={date}
                  onClick={() => openDetail(date)}
                  onDoubleClick={() => void togglePeriod(date)}
                  className={`relative flex min-h-11 min-w-0 flex-col items-center justify-center rounded-lg text-[11px] transition duration-200 ${
                    isActive
                      ? "bg-accent/20 font-semibold text-accent-dark"
                      : isToday
                      ? "bg-primary/15 font-semibold text-primary"
                      : "text-ink hover:bg-line/40"
                  }`}
                >
                  <span className={periodDone ? "flex h-7 w-7 items-center justify-center rounded-full bg-[#F8D9DC] text-[#A45D67]" : "flex h-7 w-7 items-center justify-center"}>{d}</span>
                  <span className="flex h-3 items-center justify-center gap-0.5">
                    {exDone && (
                      <Dumbbell className="h-3 w-3 text-accent" strokeWidth={2.25} />
                    )}
                    {bwDone && (
                      <span className="text-[10px] leading-none">💩</span>
                    )}
                  </span>
                  <span
                    className={`h-3 text-[9px] font-medium tabular-nums leading-3 ${
                      weight?.trend === "up"
                        ? "text-red-500"
                        : weight?.trend === "down"
                        ? "text-green-600"
                        : "text-ink-soft"
                    }`}
                    title={weight ? `体重 ${jin(weight.value)} 斤，${
                      weight.trend === "up" ? "较上次增加"
                      : weight.trend === "down" ? "较上次减少"
                      : weight.trend === "same" ? "与上次相同"
                      : "首次记录"
                    }` : undefined}
                  >
                    {weight ? jin(weight.value) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 日历日期详情（页内内联展开，极简文字，不弹窗） */}
      {detailDate && (
        <Card>
          <CardContent>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-medium text-primary">{detailDate} 记录</p>
              <button
                onClick={() => setDetailDate(null)}
                className="text-xs text-ink-faint transition duration-200 hover:text-primary"
              >
                收起
              </button>
            </div>
            <div className="space-y-1 text-sm text-ink">
              {detailExercise.map((r, i) => (
                <p key={i}>
                  {r.project} {r.duration} 分钟 · {inferredTimeRange(r.createdAt, r.duration)}
                </p>
              ))}
              {detailWeight != null && <p>体重 {jin(detailWeight)} 斤</p>}
              {detailBowel && <p>已排便</p>}
              {detailExercise.length === 0 &&
                detailWeight == null &&
                !detailBowel && <p className="text-ink-faint">当天无记录</p>}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 运动打卡（与体重模块一致的小框样式） */}
      <div className="rounded-xl border border-line bg-[#FFF8E6] p-3">
      <Card className="border-0 bg-transparent p-0">
        <CardContent>
          <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-primary">
            <Dumbbell className="h-4 w-4" /> 运动打卡
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
            <div className="min-w-0">
              <select
                id="exercise-project"
                value={checkInProject}
                onChange={(e) => setCheckInProject(e.target.value)}
                aria-label="运动项目"
                className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="" disabled>请选择</option>
                <option value="爬坡">爬坡</option>
                <option value="塑性">塑性</option>
              </select>
            </div>
            <div className="min-w-0">
              <Input
                id="exercise-duration"
                type="number"
                inputMode="numeric"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                onEnterSubmit={saveExercise}
                enterKeyHint="done"
                aria-label="运动时长"
                placeholder="30"
              />
            </div>
            <Button
              variant="accent"
              className="h-11 shrink-0 px-3"
              onClick={saveExercise}
              disabled={!checkInProject || !duration}
            >
              保存
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 运动历史（可编辑 / 删除，统一折叠） */}
      <FoldList
        items={history}
        startCollapsed
        title={
          <p className="text-sm font-medium text-primary">
            运动历史（{history.length}）
          </p>
        }
        empty={
          <Card>
            <CardContent className="py-10 text-center text-sm text-ink-faint">
              还没有运动记录
            </CardContent>
          </Card>
        }
        renderItem={(r) => (
          <Card key={r.id}>
            <CardContent>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    {r.project}
                    <span className="ml-2 text-xs text-ink-faint">
                      {r.duration} 分钟
                    </span>
                  </p>
                  <p className="mt-0.5 tabular text-[11px] text-ink-faint">
                    {r.date} · {inferredTimeRange(r.createdAt, r.duration)}
                  </p>
                  {r.note && (
                    <p className="mt-1 text-[13px] text-ink-soft">{r.note}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={() => startEdit(r)}
                    aria-label="编辑"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-ink-faint transition duration-200 hover:bg-line/50 hover:text-primary"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => remove(r.id)}
                    aria-label="删除"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-ink-faint transition duration-200 hover:bg-line/50 hover:text-red-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      />
      </div>

      {/* 编辑弹层（仅用于编辑已有记录） */}
      <Sheet
        open={!!sheetDate}
        onClose={() => {
          setSheetDate(null);
          cancelEdit();
        }}
        title={sheetDate || ""}
      >
        <div className="space-y-4">
          <p className="text-xs font-medium text-primary">编辑运动记录</p>
          <div>
            <Label>运动项目</Label>
            <Input
              value={project}
              onChange={(e) => setProject(e.target.value)}
              placeholder="如：慢跑 / 瑜伽 / 力量训练"
            />
          </div>
          <div>
            <Label>时长（分钟）</Label>
            <Input
              type="number"
              inputMode="numeric"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              onEnterSubmit={saveEdit}
              enterKeyHint="done"
              placeholder="30"
            />
          </div>
          <div>
            <Label>备注（可选）</Label>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="今天的状态、配速、感受…"
              rows={3}
            />
          </div>
          <Button
            variant="accent"
            className="w-full"
            onClick={saveEdit}
            disabled={!project.trim() || !duration}
          >
            <Dumbbell className="h-4 w-4" />
            更新记录
          </Button>
          <Button variant="ghost" className="w-full" onClick={cancelEdit}>
            取消编辑
          </Button>
        </div>
      </Sheet>

      {/* 身体指标：体重 / 排便 */}
      <div className="space-y-5 pt-1">
        {/* 体重 */}
        <Card id="weight-record" className="rounded-xl border border-line bg-[#FDF0F2] p-3">
          <CardContent>
            <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-primary">
              <Scale className="h-4 w-4" /> 体重 · 输入公斤
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                step="0.1"
                inputMode="decimal"
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                onEnterSubmit={saveWeight}
                enterKeyHint="done"
                aria-label="今日体重（公斤）"
                placeholder="如 65.5"
                className="min-w-0 flex-1"
              />
              <Button
                variant="accent"
                className="h-11 shrink-0 px-4"
                onClick={saveWeight}
                disabled={!weightInput.trim()}
              >
                保存
              </Button>
            </div>
            {weights.length > 0 && (
              <div className="mt-4">
                <FoldList
                  items={weights}
                  startCollapsed
                  title={
                    <p className="text-xs font-medium text-primary">
                      近期记录（{weights.length}）
                    </p>
                  }
                  renderItem={(w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between rounded-xl bg-line/30 px-3 py-2"
                    >
                      <div className="flex min-w-0 items-baseline gap-2">
                        <span className="tabular text-sm font-medium text-ink">
                          {jin(w.value)}
                        </span>
                        <span className="text-[11px] text-ink-faint">斤</span>
                        <span className="tabular text-[11px] text-ink-faint">
                          {w.date}
                        </span>
                      </div>
                      <div className="flex min-w-0 items-center gap-2">
                        {w.note && (
                          <span className="max-w-[40%] truncate text-[11px] text-ink-soft">
                            {w.note}
                          </span>
                        )}
                        <button
                          onClick={() => deleteWeight(w.id)}
                          aria-label="删除体重记录"
                          className="shrink-0 text-ink-faint transition duration-200 hover:text-red-500"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                />
              </div>
            )}
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-primary">体重趋势（斤）</p>
              </div>
              <div className="mb-3 grid gap-2 sm:grid-cols-3">
                {([
                  { stage: 105, value: goal105Date, setValue: setGoal105Date },
                  { stage: 100, value: goal100Date, setValue: setGoal100Date },
                  { stage: 95, value: goalTargetDate, setValue: setGoalTargetDate },
                ] as const).map(({ stage, value, setValue }) => (
                  <label key={stage} className="flex items-center gap-2 text-xs text-ink-soft sm:flex-col sm:items-start">
                    <span className="w-12 shrink-0 sm:w-auto">{stage} 斤</span>
                    <Input
                      type="date"
                      value={value}
                      onChange={(event) => {
                        setValue(event.target.value);
                        void updateGoalDate(stage, event.target.value);
                      }}
                      className="h-9 min-w-0 flex-1 px-2 text-xs sm:w-full"
                      aria-label={`${stage}斤预计达成日期`}
                    />
                  </label>
                ))}
              </div>
              <div className="flex items-start gap-1">
                <div
                  className="flex w-10 shrink-0 flex-col gap-1 pt-1"
                  role="group"
                  aria-label="体重趋势时间范围"
                >
                  {([
                    { value: 7, label: "7天" },
                    { value: 30, label: "30天" },
                    { value: "all", label: "全部" },
                  ] as const).map((option) => {
                    const selected = weightRange === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setWeightRange(option.value)}
                        aria-pressed={selected}
                        className={`h-7 w-10 rounded-md px-0 text-[11px] font-medium transition-colors ${
                          selected
                            ? "bg-primary text-white"
                            : "bg-[#F2F2F0] text-ink-soft hover:bg-white/70 hover:text-ink"
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
                <div className="min-w-0 flex-1">
                  {chartWeights.length > 0 ? (
                    <WeightChart data={chartWeights} />
                  ) : (
                    <div className="flex h-[168px] items-center justify-center text-xs text-ink-faint">
                      此范围暂无体重记录
                    </div>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 排便记录 */}
        <Card className="rounded-xl border border-line bg-[#F5F0FA] p-3">
          <CardContent>
            <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-primary">
              <span aria-hidden="true">💩</span> 排便记录
            </div>
            {bowelLog.length > 0 && (
              <div className="mt-4">
                <FoldList
                  items={bowelLog}
                  startCollapsed
                  title={
                    <p className="text-xs font-medium text-primary">
                      打卡日志（{bowelLog.length}）
                    </p>
                  }
                  renderItem={(b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between rounded-xl bg-line/30 px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-accent" />
                        <span className="tabular text-sm text-ink">{b.date}</span>
                        {b.note && (
                          <span className="truncate text-[11px] text-ink-soft">
                            {b.note}
                          </span>
                        )}
                      </div>
                      <button
                        onClick={() => deleteBowel(b.id)}
                        aria-label="删除打卡记录"
                        className="shrink-0 text-ink-faint transition duration-200 hover:text-red-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
