"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { History, Utensils } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { FoodRecordList } from "@/components/food/food-record-list";
import { FoodRecordSheet } from "@/components/food/food-record-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  addFoodRecord,
  addFoodSupplementRecord,
  deleteFoodRecord,
  FOOD_SUPPLEMENT_MARKERS,
  FOOD_SUPPLEMENT_MAX,
  getFoodRecordsForDate,
  getFoodSupplementCounts,
  updateFoodRecord,
  type FoodSupplementField,
} from "@/lib/food";
import { foodDaySummary, formatFoodDate, sortFoodRecords } from "@/lib/food-rules";
import { effectiveFoodCalories, isFoodMarker } from "@/lib/food-calorie";
import { todayKey } from "@/lib/utils";
import type { FoodRecord } from "@/lib/db/db";

const SUPPLEMENT_BUTTONS: { field: FoodSupplementField; label: string }[] = [
  { field: "vitamin", label: FOOD_SUPPLEMENT_MARKERS.vitamin },
  { field: "protein", label: FOOD_SUPPLEMENT_MARKERS.protein },
  { field: "xiaoyao", label: FOOD_SUPPLEMENT_MARKERS.xiaoyao },
  { field: "shenling", label: FOOD_SUPPLEMENT_MARKERS.shenling },
];

export default function FoodPage() {
  const today = useMemo(() => todayKey(), []);
  const [records, setRecords] = useState<FoodRecord[]>([]);
  const [ready, setReady] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<FoodRecord | undefined>();
  const [foodText, setFoodText] = useState("");
  const [foodSaving, setFoodSaving] = useState(false);
  const [supplementCounts, setSupplementCounts] = useState<Record<FoodSupplementField, number>>({ vitamin: 0, protein: 0, xiaoyao: 0, shenling: 0 });
  const [feedback, setFeedback] = useState("");
  const foodSavingRef = useRef(false);
  const summary = foodDaySummary(records);
  const estimatedCalories = records.reduce((sum, record) => sum + (effectiveFoodCalories(record) ?? 0), 0);
  const estimatedCount = records.filter((record) => !isFoodMarker(record.content) && effectiveFoodCalories(record) != null).length;
  const unestimatedCount = records.filter((record) => !isFoodMarker(record.content) && effectiveFoodCalories(record) == null).length;

  useEffect(() => {
    async function loadToday() {
      try {
        const nextRecords = await getFoodRecordsForDate(today);
        setRecords(nextRecords);
        setSupplementCounts(await getFoodSupplementCounts(today));
      } finally {
        setReady(true);
      }
    }
    void loadToday();
  }, [today]);

  async function refreshSupplementCounts() {
    setSupplementCounts(await getFoodSupplementCounts(today));
  }

  function openEdit(record: FoodRecord) {
    setEditing(record);
    setSheetOpen(true);
  }

  function showFeedback(message: string) {
    setFeedback(message);
    window.setTimeout(() => setFeedback(""), 2500);
  }

  function saved(record: FoodRecord) {
    setRecords((current) =>
      sortFoodRecords([record, ...current.filter((item) => item.id !== record.id)])
    );
    void refreshSupplementCounts();
    showFeedback("已保存饮食记录");
  }

  async function addFood() {
    const content = foodText.trim();
    if (!content || foodSavingRef.current) return;
    foodSavingRef.current = true;
    setFoodSaving(true);
    try {
      const record = await addFoodRecord(content, false);
      setRecords((current) => sortFoodRecords([...current, record]));
      setFoodText("");
      showFeedback("已保存饮食记录");
    } finally {
      foodSavingRef.current = false;
      setFoodSaving(false);
    }
  }

  async function toggleStatus(record: FoodRecord, isUnplanned: boolean) {
    if (record.id == null || record.isUnplanned === isUnplanned) return;
    const updated = await updateFoodRecord(record.id, record.content, isUnplanned);
    setRecords((current) => sortFoodRecords(current.map((item) => item.id === updated.id ? updated : item)));
    showFeedback(isUnplanned ? "已标记为计划外饮食" : "已标记为正常饮食");
  }

  async function addSupplement(field: FoodSupplementField) {
    if (supplementCounts[field] >= FOOD_SUPPLEMENT_MAX[field]) return;
    const marker = await addFoodSupplementRecord(today, field);
    if (!marker) return;
    setRecords((current) => sortFoodRecords([...current, marker]));
    setSupplementCounts((current) => ({ ...current, [field]: Math.min(FOOD_SUPPLEMENT_MAX[field], current[field] + 1) }));
    showFeedback(`已记录${FOOD_SUPPLEMENT_MARKERS[field]}`);
  }

  async function remove(record: FoodRecord) {
    if (record.id == null) return;
    if (!window.confirm(`删除“${record.content}”这条饮食记录吗？`)) return;
    await deleteFoodRecord(record.id);
    setRecords((current) => current.filter((item) => item.id !== record.id));
    void refreshSupplementCounts();
    showFeedback("已删除饮食记录");
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={`今天 · ${formatFoodDate(today)}`}
        desc={summary.total > 0
          ? `${summary.total} 次记录 · ${summary.unplanned} 次计划外`
          : "随手记下什么时候吃了什么，不做评价"}
      />

      <section className="border-y border-line py-3">
        <p className="text-xs text-ink-faint">今日摄入 · 估算</p>
        <p className="mt-1 text-2xl font-semibold tracking-tight text-primary">
          {estimatedCount > 0 ? `≈ ${Math.round(estimatedCalories)} kcal` : "—"}
        </p>
        {unestimatedCount > 0 && <p className="mt-1 text-xs text-ink-faint">部分记录未估算</p>}
      </section>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SUPPLEMENT_BUTTONS.map(({ field, label }) => {
          const count = Math.min(supplementCounts[field], FOOD_SUPPLEMENT_MAX[field]);
          const max = FOOD_SUPPLEMENT_MAX[field];
          const complete = count >= max;
          return (
            <button
              key={field}
              type="button"
              onClick={() => void addSupplement(field)}
              disabled={complete}
              aria-label={`${label}，已记录 ${count}/${max} 次`}
              aria-pressed={complete}
              className={`relative flex h-10 items-center justify-center overflow-hidden rounded-xl border text-sm transition disabled:cursor-default ${complete ? "border-[#D8D8D2] bg-[#ECECE8] text-[#999991]" : "border-line bg-surface text-ink-soft hover:bg-line/40"}`}
            >
              {max === 1 && complete && <span className="pointer-events-none absolute inset-0 bg-[#E3E3DE]/60" />}
              {max === 3 && <span className="pointer-events-none absolute inset-0 grid grid-cols-3" aria-hidden="true">
                {Array.from({ length: max }, (_, index) => <span key={index} className={`${index < count ? "bg-[#E3E3DE]/75" : "bg-transparent"} ${index < max - 1 ? "border-r border-[#D9D9D2]/70" : ""}`} />)}
              </span>}
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex gap-2">
        <Input
          value={foodText}
          onChange={(event) => setFoodText(event.target.value)}
          onEnterSubmit={addFood}
          enterKeyHint="done"
          placeholder="吃了什么？"
          maxLength={160}
        />
        <Button variant="accent" onClick={addFood} disabled={!foodText.trim() || foodSaving}>
          {foodSaving ? "保存中…" : "保存"}
        </Button>
      </div>

      <section className="border-y border-line">
        {!ready ? (
          <p className="py-10 text-center text-sm text-ink-faint">加载中…</p>
        ) : records.length === 0 ? (
          <div className="py-12 text-center">
            <Utensils className="mx-auto h-5 w-5 text-primary" strokeWidth={1.6} />
            <p className="mt-3 text-sm text-ink-soft">今天还没有饮食记录</p>
            <p className="mt-1 text-xs text-ink-faint">吃完随手记一句就好</p>
          </div>
        ) : (
          <FoodRecordList records={records} onEdit={openEdit} onDelete={remove} onToggleStatus={toggleStatus} />
        )}
      </section>

      {feedback && (
        <p className="rounded-lg bg-[#F2F2F0] px-3 py-2 text-center text-xs text-ink-soft">
          {feedback}
        </p>
      )}

      <Link
        href="/food/history"
        className="flex h-11 items-center justify-center gap-2 rounded-xl text-sm text-ink-soft transition hover:bg-line/50"
      >
        <History className="h-4 w-4" /> 查看历史饮食
      </Link>

      <FoodRecordSheet
        open={sheetOpen}
        isUnplanned={editing?.isUnplanned ?? false}
        existing={editing}
        onClose={() => {
          setSheetOpen(false);
          setEditing(undefined);
        }}
        onSaved={(record) => {
          saved(record);
          setSheetOpen(false);
          setEditing(undefined);
        }}
      />
    </div>
  );
}
