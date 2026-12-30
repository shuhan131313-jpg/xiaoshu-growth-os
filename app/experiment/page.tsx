"use client";

import { useEffect, useMemo, useState } from "react";
import { Microscope, Search, Check, ChevronDown } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Sheet } from "@/components/common/sheet";
import { PageHeader } from "@/components/common/page-header";
import { repos } from "@/lib/db/repo";
import type { ExperimentRecord } from "@/lib/db/db";
import { todayKey } from "@/lib/utils";
import { bumpGrowthStep } from "@/lib/growth";
import { setTodayTask } from "@/lib/summary";

const CATEGORIES = ["实验记录", "注意事项", "小tips"] as const;
type ExperimentCategory = (typeof CATEGORIES)[number];

function categoryOf(record: ExperimentRecord): ExperimentCategory {
  return record.category && CATEGORIES.includes(record.category) ? record.category : "实验记录";
}

function editableText(record: ExperimentRecord): string {
  return [record.name, record.note, record.steps && `步骤：${record.steps}`, record.result && `结果：${record.result}`, record.improvement && `改进：${record.improvement}`]
    .filter(Boolean).join("\n");
}

export default function ExperimentPage() {
  const today = todayKey();
  const [note, setNote] = useState("");
  const [category, setCategory] = useState<ExperimentCategory>("实验记录");
  const [history, setHistory] = useState<ExperimentRecord[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyCategory, setHistoryCategory] = useState<ExperimentCategory>("实验记录");
  const [query, setQuery] = useState("");
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState<ExperimentRecord | null>(null);
  const [editNote, setEditNote] = useState("");
  const [editCategory, setEditCategory] = useState<ExperimentCategory>("实验记录");

  async function refresh() {
    const all = await repos.experiment.all();
    setHistory(all.sort((a, b) => b.createdAt - a.createdAt));
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 全部历史（跨月完整保留），搜索也覆盖所有月份
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchingCategory = history.filter((record) => categoryOf(record) === historyCategory);
    if (!q) return matchingCategory;
    return matchingCategory.filter((h) =>
      [h.name, h.type, h.steps, h.result, h.improvement, h.note, categoryOf(h)]
        .filter(Boolean)
        .some((f) => String(f).toLowerCase().includes(q))
    );
  }, [history, historyCategory, query]);

  async function save() {
    if (!note.trim()) return;
    await repos.experiment.add({
      date: today,
      category,
      note: note.trim(),
      createdAt: Date.now(),
    });
    await setTodayTask(today, "experiment", true);
    await bumpGrowthStep();
    setNote("");
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    refresh();
  }

  async function remove(id?: number) {
    if (id == null) return;
    await repos.experiment.delete(id);
    refresh();
  }

  function openEdit(record: ExperimentRecord) {
    setEditing(record);
    setEditNote(editableText(record));
    setEditCategory(categoryOf(record));
  }

  async function saveEdit() {
    if (editing?.id == null || !editNote.trim()) return;
    await repos.experiment.update(editing.id, {
      note: editNote.trim(),
      category: editCategory,
      name: undefined,
      steps: undefined,
      result: undefined,
      improvement: undefined,
    });
    setEditing(null);
    await refresh();
  }

  return (
    <div className="space-y-5">
      <PageHeader title="实验记录" desc="把每一步操作留下，复盘时有据可循" />

      {/* 记录表单：单一自由文本框 */}
      <Card>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="experiment-note">写下实验相关的内容</Label>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as ExperimentCategory)}
              aria-label="新记录分类"
              className="h-9 shrink-0 rounded-xl border border-line bg-surface px-2 text-xs text-ink"
            >
              {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <Textarea
            id="experiment-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={8}
            placeholder="随时把实验相关的想法、操作、观察、结论写在这里…"
          />
          <Button
            variant="accent"
            className="w-full"
            onClick={save}
            disabled={!note.trim()}
          >
            <Microscope className="h-4 w-4" /> 保存{category}
          </Button>
          {saved && (
            <p className="flex items-center justify-center gap-1 text-sm text-accent-dark">
              <Check className="h-4 w-4" /> 已保存
            </p>
          )}
        </CardContent>
      </Card>

      <section>
        <button type="button" onClick={() => setHistoryOpen((open) => !open)} aria-expanded={historyOpen} className="flex w-full items-center justify-between rounded-lg px-1 py-2 text-left text-sm font-medium text-primary hover:bg-line/50">
          <span>历史记录（{history.length}）</span>
          <ChevronDown className={`h-4 w-4 text-ink-faint transition-transform ${historyOpen ? "rotate-180" : ""}`} />
        </button>
        {historyOpen && <div className="mt-3 space-y-3">
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="历史记录分类">
            {CATEGORIES.map((item) => <button key={item} type="button" onClick={() => setHistoryCategory(item)} aria-pressed={historyCategory === item} className={`rounded-lg border px-1 py-2 text-xs ${historyCategory === item ? "border-primary bg-primary text-white" : "border-line bg-surface text-ink-soft"}`}>{item}</button>)}
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索历史内容…" aria-label="搜索历史内容" className="h-9 pl-9 text-[13px]" />
          </div>
          {filtered.length === 0 ? <Card><CardContent className="py-10 text-center text-sm text-ink-faint">{history.length === 0 ? "还没有实验记录" : "这一类暂无匹配记录"}</CardContent></Card> :
            filtered.map((record) => <Card key={record.id}><CardContent>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{categoryOf(record)}</p>
                  <p className="mt-0.5 text-xs text-ink-faint">{record.date}{record.type ? ` · ${record.type}` : ""}{record.duration ? ` · ${record.duration} 分钟` : ""}</p>
                </div>
                <div className="flex shrink-0 gap-3 text-xs">
                  <button type="button" onClick={() => openEdit(record)} className="text-primary">编辑</button>
                  <button type="button" onClick={() => remove(record.id)} className="text-ink-faint hover:text-primary">删除</button>
                </div>
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink-soft">{editableText(record)}</p>
            </CardContent></Card>)}
        </div>}
      </section>

      <Sheet open={editing != null} onClose={() => setEditing(null)} title="编辑实验记录">
        <div className="space-y-3">
          <Label htmlFor="experiment-edit-category">分类</Label>
          <select id="experiment-edit-category" value={editCategory} onChange={(event) => setEditCategory(event.target.value as ExperimentCategory)} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink">
            {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <Label htmlFor="experiment-edit-note">内容</Label>
          <Textarea id="experiment-edit-note" value={editNote} onChange={(event) => setEditNote(event.target.value)} rows={9} className="min-h-[180px] resize-y" />
          <Button variant="accent" className="w-full" onClick={saveEdit} disabled={!editNote.trim()}>保存修改</Button>
        </div>
      </Sheet>
    </div>
  );
}
