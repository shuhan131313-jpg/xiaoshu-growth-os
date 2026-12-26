"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Apple, Trash2 } from "lucide-react";
import { AppleClock } from "@/components/time/apple-clock";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/common/page-header";
import { repos } from "@/lib/db/repo";
import {
  MANUAL_TIME_BLOCK_KINDS,
  TIME_BLOCK_COLORS,
  TIME_SUMMARY_COLORS,
  TIME_SUMMARY_LABELS,
  TIME_SUMMARY_ORDER,
  activityDayKey,
  activityDayRemainingMinutes,
  blockDuration,
  exerciseBlock,
  focusBlock,
  formatClockMinute,
  manualBlock,
  summarizeTimeBlocks,
  type DisplayTimeBlock,
} from "@/lib/time-blocks";
import type { TimeBlockKind } from "@/lib/db/db";
import { summarizeMonthlySleep } from "@/lib/sleep-summary";
import { todayKey } from "@/lib/utils";

export default function TimePage() {
  const today = activityDayKey();
  const [date, setDate] = useState(today);
  const [nowMinute, setNowMinute] = useState(() => currentMinute());
  const [blocks, setBlocks] = useState<DisplayTimeBlock[]>([]);
  const [sleepStats, setSleepStats] = useState({ earlySleepDays: 0, earlyWakeDays: 0 });
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<TimeBlockKind>("other");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [recentMinutes, setRecentMinutes] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const [researchAll, exerciseAll, allManual] = await Promise.all([
      repos.research.all(),
      repos.exercise.all(),
      repos.timeBlocks.all(),
    ]);
    const manual = allManual.filter((record) => record.date === date);
    setSleepStats(summarizeMonthlySleep(allManual, todayKey().slice(0, 7)));
    const belongsToClockDay = (record: { date: string; createdAt: number }) =>
      Number.isFinite(record.createdAt)
        ? activityDayKey(new Date(record.createdAt)) === date
        : record.date === date;
    const research = researchAll.filter(belongsToClockDay);
    const exercise = exerciseAll.filter(belongsToClockDay);
    setBlocks([
      ...research.map(focusBlock),
      ...exercise.map(exerciseBlock),
      ...manual.map(manualBlock),
    ].sort((a, b) => {
      const startA = ((a.startMinute % 1440) + 1440) % 1440;
      const startB = ((b.startMinute % 1440) + 1440) % 1440;
      return startA - startB;
    }));
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMinute(currentMinute()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const dayBlocks = useMemo(() => blocks, [blocks]);
  const summaryMinutes = useMemo(
    () => summarizeTimeBlocks(dayBlocks, date === activityDayKey() ? activityDayRemainingMinutes() : undefined),
    [dayBlocks, date, nowMinute]
  );

  async function addManualBlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const now = new Date();
    const isRecent = recentMinutes.trim() !== "";
    const duration = Number(recentMinutes.trim());
    if (isRecent && (!/^\d+$/.test(recentMinutes.trim()) || duration < 1 || duration >= 1440)) {
      setMessage("请输入 1—1439 分钟的时长");
      return;
    }
    const end = isRecent ? now.getHours() * 60 + now.getMinutes() : parseTime(endTime);
    const start = isRecent && end != null ? end - duration : parseTime(startTime);
    if (start == null || end == null || start === end) {
      setMessage("请输入有效的起止时间");
      return;
    }
    const recordDate = isRecent ? activityDayKey(now) : date;
    await repos.timeBlocks.add({
      date: recordDate,
      startMinute: start,
      endMinute: end,
      kind,
      label: label.trim() || MANUAL_TIME_BLOCK_KINDS.find((item) => item.value === kind)?.label || "其他",
      createdAt: now.getTime(),
    });
    setLabel("");
    setStartTime("");
    setEndTime("");
    setRecentMinutes("");
    if (recordDate === date) await load();
    else setDate(recordDate);
    setMessage("时间段已记录");
  }

  async function removeManualBlock(id: string) {
    if (!id.startsWith("manual-")) return;
    const numericId = Number(id.slice("manual-".length));
    if (!Number.isFinite(numericId)) return;
    await repos.timeBlocks.delete(numericId);
    await load();
  }

  return (
    <div className="space-y-5">
      <PageHeader title="苹果时钟" />

      <Card className="rounded-xl border border-line bg-[#F1F5FB] p-3">
        <CardContent>
          <form onSubmit={addManualBlock} className="space-y-2">
            <div className="flex w-full gap-1.5" role="group" aria-label="时间段类型和内容">
              {MANUAL_TIME_BLOCK_KINDS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setKind(item.value)}
                  className={`min-w-0 flex-1 rounded-xl border px-1 py-2 text-[11px] transition ${kind === item.value ? "border-primary bg-[#E8EEF5] font-medium text-primary" : "border-line bg-surface text-ink-soft"}`}
                  style={kind === item.value ? { boxShadow: `inset 0 -2px 0 ${item.color}` } : undefined}
                >
                  {item.label}
                </button>
              ))}
              <Input
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="内容"
                aria-label="具体做了什么"
                className="h-10 w-[15%] shrink-0 px-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,0.8fr)_minmax(0,0.75fr)] gap-1.5">
              <Input type="text" inputMode="numeric" maxLength={5} value={startTime} onChange={(event) => setStartTime(event.target.value)} placeholder="开始" aria-label="开始时间" className="h-11 min-w-0 px-2 text-xs" />
              <Input type="text" inputMode="numeric" maxLength={5} value={endTime} onChange={(event) => setEndTime(event.target.value)} placeholder="结束" aria-label="结束时间" className="h-11 min-w-0 px-2 text-xs" />
              <Input type="text" inputMode="numeric" value={recentMinutes} onChange={(event) => setRecentMinutes(event.target.value)} placeholder="60" aria-label="截至现在的时长，分钟" className="h-11 min-w-0 px-2 text-center text-xs" />
              <Button variant="accent" className="h-11 min-w-0 px-1 text-xs" type="submit">记录</Button>
            </div>
          </form>
          {message && <p className="mt-2 text-center text-xs text-ink-faint">{message}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col items-center gap-3">
          <div className="flex w-full items-center justify-between">
            <p className="flex items-center gap-1.5 text-sm font-medium text-primary"><Apple className="h-4 w-4" />时间记录</p>
            <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="h-9 w-auto px-2 text-xs" aria-label="查看日期" />
          </div>
          <div className="grid w-full grid-cols-2 divide-x divide-line border-y border-line py-1.5 text-center" aria-label="本月早睡早起统计">
            <p className="text-[11px] text-ink-soft">早睡 <span className="tabular font-semibold text-primary">{sleepStats.earlySleepDays}</span> 天</p>
            <p className="text-[11px] text-ink-soft">早起 <span className="tabular font-semibold text-primary">{sleepStats.earlyWakeDays}</span> 天</p>
          </div>
          <div className="grid w-full grid-cols-4 gap-1.5 pb-0.5" aria-label="当天各类别时长">
            {TIME_SUMMARY_ORDER.filter((kindName) => kindName === "blank" || summaryMinutes[kindName] > 0).map((kindName) => {
              const color = TIME_SUMMARY_COLORS[kindName];
              return (
                <span
                  key={kindName}
                  className="min-w-0 rounded-xl border px-1 py-1.5 text-center text-[10px] leading-none text-primary"
                  style={{ borderColor: color, backgroundColor: `${color}28` }}
                >
                  {TIME_SUMMARY_LABELS[kindName]}：{(summaryMinutes[kindName] / 60).toFixed(1)}H
                </span>
              );
            })}
          </div>
          <AppleClock blocks={dayBlocks} />
        </CardContent>
      </Card>

      {dayBlocks.length > 0 && (
        <Card>
          <CardContent>
            <p className="mb-3 text-sm font-medium text-primary">当天时间段</p>
            <div className="divide-y divide-line border-y border-line">
              {dayBlocks.map((block) => (
                <div key={block.id} className="flex items-center gap-2 py-3">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: TIME_BLOCK_COLORS[block.kind] }} />
                  <span className="tabular w-28 shrink-0 text-xs text-ink-faint">{formatClockMinute(block.startMinute)}-{formatClockMinute(block.endMinute)}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{block.label}</span>
                  <span className="text-[10px] text-ink-faint">{block.source === "focus" ? "专注" : block.source === "exercise" ? "运动" : `${blockDuration(block.startMinute, block.endMinute)} min`}</span>
                  {block.source === "manual" && <button type="button" onClick={() => removeManualBlock(block.id)} aria-label="删除时间段" className="shrink-0 p-1 text-ink-faint hover:text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function parseTime(value: string): number | null {
  const raw = value.trim();
  const compact = /^(\d{4})$/.exec(raw);
  const match = compact
    ? [raw, raw.slice(0, 2), raw.slice(2)]
    : /^(\d{1,2})[:：](\d{1,2})$/.exec(raw);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

function currentMinute(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}
