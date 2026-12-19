"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Wallet,
  Pencil,
  Trash2,
  X,
  CalendarDays,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/common/page-header";
import { FoldList } from "@/components/common/fold-list";
import { Sheet } from "@/components/common/sheet";
import { repos } from "@/lib/db/repo";
import type { AccountRecord } from "@/lib/db/db";
import {
  getAccountTotals,
  getAccountDailyMap,
  getAccountByDate,
  extractAmount,
} from "@/lib/summary";
import { todayKey } from "@/lib/utils";
import { normalizeAccountEdit, sumAccountRecords } from "@/lib/account-rules";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
const BASELINE = 30000; // 基准额度参考值
const EXPENSE_CATEGORIES = ["生活", "买菜", "娱乐", "聚餐", "话费", "其他"] as const;
const INCOME_CATEGORIES = ["补助", "红包", "其他"] as const;
const CATEGORY_COLORS: Record<string, { background: string; color: string }> = {
  生活: { background: "#E7EEF8", color: "#385C85" },
  买菜: { background: "#E4F1DE", color: "#457343" },
  娱乐: { background: "#F1E5F6", color: "#79518A" },
  聚餐: { background: "#FBE8DB", color: "#A65E38" },
  话费: { background: "#DFEFF1", color: "#397A83" },
  补助: { background: "#E9ECFA", color: "#5865A0" },
  红包: { background: "#FBE3E6", color: "#A84E64" },
  其他: { background: "#EFEAE2", color: "#716354" },
  未分类: { background: "#ECECEC", color: "#777777" },
};

function categoryOf(record: AccountRecord): string {
  const options = record.type === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  return record.category && (options as readonly string[]).includes(record.category) ? record.category : "未分类";
}

function CategoryTag({ record }: { record: AccountRecord }) {
  const category = categoryOf(record);
  return <span className="mr-1.5 inline-block rounded px-1.5 py-0.5 align-middle text-[10px] font-medium" style={CATEGORY_COLORS[category]}>{category}</span>;
}

/** 取记录所属自然月（YYYY-MM），异常数据返回空串 */
function monthOf(r: AccountRecord): string {
  return typeof r.date === "string" ? r.date.slice(0, 7) : "";
}

/** 月份位移：YYYY-MM 往前/往后 delta 个月 */
function shiftYearMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}


/**
 * 顶部结余位置可视化：
 * - 用细线和圆点表达结余在基准额度中的位置。
 * - 位置由结余占基准值的比例决定（夹在 0~100%）。
 * - 不改变记账计算，只调整视觉表达。
 */
function TreeTrack({ balance }: { balance: number }) {
  const ratio = Math.max(0, Math.min(1, balance / BASELINE)); // 0~1
  const leftPct = 4 + ratio * 92; // 留白，避免贴边

  return (
    <div className="relative h-28">
      {/* 基准刻度说明 */}
      <div className="mb-2 flex items-center justify-between text-[11px] text-ink-faint">
        <span>0</span>
        <span>结余 = 收入 − 支出 · 基准 {BASELINE}</span>
        <span>+{BASELINE}</span>
      </div>
      {/* 结余轨道 */}
      <div className="absolute bottom-6 left-0 right-0 h-px bg-primary/30" />
      {/* 基准中点标记 */}
      <div className="absolute bottom-6 left-1/2 h-2 w-px -translate-x-1/2 bg-primary/40" />
      {/* 结余位置 */}
      <div
        className="absolute bottom-[19px] transition-all duration-500 ease-out"
        style={{ left: `${leftPct}%`, transform: "translateX(-50%)" }}
      >
        <span className={`block h-4 w-4 rounded-full border-4 border-white shadow-card ${balance >= 0 ? "bg-primary" : "bg-ink-faint"}`} />
      </div>
    </div>
  );
}

export default function AccountPage() {
  const today = useMemo(() => new Date(), []);
  // 当前自然月（YYYY-MM）：「本月 / 上月」汇总与默认查看月份都以此为基准
  const curMonth = useMemo(() => todayKey().slice(0, 7), [today]);
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth()); // 0-11

  // 顶部总览
  const [totals, setTotals] = useState<{
    income: number;
    expense: number;
    balance: number;
  }>({ income: 0, expense: 0, balance: 0 });

  // 支出框
  const [expenseText, setExpenseText] = useState("");
  const [expenseCategory, setExpenseCategory] = useState<string>("生活");
  // 收入框
  const [incomeText, setIncomeText] = useState("");
  const [incomeCategory, setIncomeCategory] = useState<string>("补助");
  const [addingType, setAddingType] = useState<"expense" | "income" | null>(null);
  const [entryMessage, setEntryMessage] = useState<{ type: "expense" | "income"; text: string } | null>(null);
  const addingRef = useRef(false);

  // 全部记账记录（最新在前，含所有月份，按月派生展示与汇总）
  const [allRecords, setAllRecords] = useState<AccountRecord[]>([]);
  // 当前查看的月份（YYYY-MM），默认本月；由底部月份卡片点击切换
  const [viewMonth, setViewMonth] = useState(curMonth);
  // 底部汇总的游标月份：展示「游标月 + 它的上个月」，可用箭头翻更早月份
  const [cursorMonth, setCursorMonth] = useState(curMonth);
  const [summaryDetailMonth, setSummaryDetailMonth] = useState<string | null>(null);
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);

  // 日历标记
  const [dayMap, setDayMap] = useState<
    Record<string, { income: number; expense: number }>
  >({});

  // 日历点击弹窗
  const [detailDate, setDetailDate] = useState<string | null>(null);
  const [detailRecords, setDetailRecords] = useState<AccountRecord[]>([]);

  // 编辑原记录：只更新允许字段并保留原 id / createdAt。
  const [editingRecord, setEditingRecord] = useState<AccountRecord | null>(null);
  const [editType, setEditType] = useState<"expense" | "income">("expense");
  const [editCategory, setEditCategory] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const editSavingRef = useRef(false);

  const calPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  const prevMonth = useMemo(() => shiftYearMonth(curMonth, -1), [curMonth]);

  async function reload() {
    const [t, dMap] = await Promise.all([
      getAccountTotals(),
      getAccountDailyMap(calPrefix),
    ]);
    setTotals(t);
    setDayMap(dMap);
  }

  async function reloadRecords() {
    const all = (await repos.account.all()) as AccountRecord[];
    // 最新在前；全部月份记录始终保留，按月派生展示，不做任何自动删除
    setAllRecords(all.sort((a, b) => b.createdAt - a.createdAt));
  }

  useEffect(() => {
    reload();
    reloadRecords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month]);

  // 可选月份：有记录的月份 + 本月（用于翻页边界）
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    allRecords.forEach((r) => {
      const m = monthOf(r);
      if (m) set.add(m);
    });
    set.add(curMonth);
    return Array.from(set).sort().reverse(); // 最新在前
  }, [allRecords, curMonth]);

  // 当前查看月份的收支条目（每个月数据相互独立）
  const viewExpense = useMemo(
    () => allRecords.filter((r) => r.type === "expense" && monthOf(r) === viewMonth),
    [allRecords, viewMonth]
  );
  const viewIncome = useMemo(
    () => allRecords.filter((r) => r.type === "income" && monthOf(r) === viewMonth),
    [allRecords, viewMonth]
  );

  /* ---- 底部月度汇总：游标月 + 它的上个月 ---- */
  const cursorPrev = useMemo(
    () => shiftYearMonth(cursorMonth, -1),
    [cursorMonth]
  );
  const cursorTotals = useMemo(
    () => sumAccountRecords(allRecords.filter((r) => monthOf(r) === cursorMonth)),
    [allRecords, cursorMonth]
  );
  const cursorPrevTotals = useMemo(
    () => sumAccountRecords(allRecords.filter((r) => monthOf(r) === cursorPrev)),
    [allRecords, cursorPrev]
  );
  const summaryRecords = useMemo(
    () => allRecords.filter((r) => monthOf(r) === summaryDetailMonth && !r.isSpecial),
    [allRecords, summaryDetailMonth]
  );

  // 最早有记账记录的月份，用于限制向前翻页的边界
  const oldestMonth = useMemo(
    () => (availableMonths.length ? availableMonths[availableMonths.length - 1] : curMonth),
    [availableMonths, curMonth]
  );
  const canGoNext = cursorMonth < curMonth;
  const canGoPrev = shiftYearMonth(cursorMonth, -1) >= oldestMonth;

  function shiftCursor(delta: number) {
    const next = shiftYearMonth(cursorMonth, delta);
    if (next > curMonth) return; // 不越过本月
    if (next < oldestMonth && shiftYearMonth(next, -1) < oldestMonth) return; // 不早于有记录的月份
    setCursorMonth(next);
  }

  async function addRecord(type: "expense" | "income", text: string) {
    const amount = extractAmount(text);
    if (amount <= 0) {
      setEntryMessage({ type, text: "请输入包含有效金额的内容" });
      return;
    }
    if (addingRef.current) return;
    addingRef.current = true;
    setAddingType(type);
    setEntryMessage(null);
    try {
      await repos.account.add({
        date: todayKey(),
        type,
        amount,
        note: text.trim() || undefined,
        category: type === "expense" ? expenseCategory : incomeCategory,
        createdAt: Date.now(),
      });
      if (type === "expense") setExpenseText("");
      else setIncomeText("");
      // 新记录记在当天，把查看月份切回本月，避免记完看不到
      setViewMonth(curMonth);
      setCursorMonth(curMonth);
      await Promise.all([reload(), reloadRecords()]);
    } finally {
      addingRef.current = false;
      setAddingType(null);
    }
  }

  async function removeRecord(id?: number) {
    if (id == null) return;
    await repos.account.delete(id);
    await Promise.all([reload(), reloadRecords()]);
    if (detailDate) {
      setDetailRecords(await getAccountByDate(detailDate));
    }
  }

  function openEdit(record: AccountRecord) {
    setEditingRecord(record);
    setEditType(record.type);
    setEditCategory(categoryOf(record) === "未分类" ? "" : categoryOf(record));
    setEditAmount(String(record.amount));
    setEditNote(record.note ?? "");
    setEditDate(record.date);
  }

  async function saveEdit() {
    if (editingRecord?.id == null || editSavingRef.current) return;
    const changes = normalizeAccountEdit({
      date: editDate,
      type: editType,
      amount: editAmount,
      note: editNote,
    });
    if (!changes) return;

    editSavingRef.current = true;
    setEditSaving(true);
    try {
      await repos.account.update(editingRecord.id, { ...changes, category: editCategory || undefined });
      setEditingRecord(null);
      await Promise.all([reload(), reloadRecords()]);
      if (detailDate) {
        setDetailRecords(await getAccountByDate(detailDate));
      }
    } finally {
      editSavingRef.current = false;
      setEditSaving(false);
    }
  }

  async function openDay(date: string) {
    const recs = await getAccountByDate(date);
    setDetailRecords(recs);
    setDetailDate(date);
  }

  async function toggleSpecial(record: AccountRecord) {
    if (record.id == null) return;
    await repos.account.update(record.id, { isSpecial: !record.isSpecial });
    await Promise.all([reload(), reloadRecords()]);
    if (detailDate) setDetailRecords(await getAccountByDate(detailDate));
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

  const expensePreview = extractAmount(expenseText);
  const incomePreview = extractAmount(incomeText);

  /** 底部可点击的月份卡片：点击即切换下方列表查看该月条目 */
  const monthBlock = (
    m: string,
    label: string,
    t: { income: number; expense: number; balance: number }
  ) => {
    const active = viewMonth === m;
    return (
      <button
        key={m}
        type="button"
        onClick={() => {
          setViewMonth(m);
          setSummaryDetailMonth(m);
          setExpandedCategory(null);
        }}
        aria-pressed={active}
        className={`mt-2 w-full rounded-xl px-3 py-3 text-left transition duration-200 ${
          active
            ? "border border-primary/50 bg-primary/10"
            : "border border-line bg-line/30 hover:border-primary/30"
        }`}
      >
        <p className="flex items-center justify-between text-xs font-medium text-ink-soft">
          <span>{label}</span>
          {summaryDetailMonth === m && <span className="text-[11px] font-normal text-primary">分类明细已展开</span>}
        </p>
        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-[11px] text-ink-faint">总收入</p>
            <p className="tabular text-sm font-semibold text-[#C2554F]">+{t.income}</p>
          </div>
          <div>
            <p className="text-[11px] text-ink-faint">总支出</p>
            <p className="tabular text-sm font-semibold text-[#5E8C6A]">-{t.expense}</p>
          </div>
          <div>
            <p className="text-[11px] text-ink-faint">结余</p>
            <p
              className={`tabular text-sm font-semibold ${
                t.balance >= 0 ? "text-accent-dark" : "text-ink"
              }`}
            >
              {t.balance >= 0 ? "+" : ""}
              {t.balance}
            </p>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader title="记账" desc="记下每一笔进出，清楚掌握收支变化" />

      {/* 顶部：30000 基准额度进度可视化 */}
      <Card>
        <CardContent>
          <div className="mb-3 flex items-center gap-1.5 text-xs font-medium text-primary">
            <Wallet className="h-4 w-4" /> 结余进度
          </div>
          <TreeTrack balance={totals.balance} />
          <div className="mt-2 flex items-center justify-between rounded-xl bg-line/30 px-3 py-2">
            <span className="text-sm text-ink-soft">当前结余</span>
            <span
              className={`tabular text-lg font-semibold ${
                totals.balance >= 0 ? "text-accent-dark" : "text-ink"
              }`}
            >
              {totals.balance >= 0 ? "+" : ""}
              {totals.balance}
              <span className="ml-1 text-xs font-normal text-ink-faint">元</span>
            </span>
          </div>
        </CardContent>
      </Card>

      {/* 支出大框 */}
      <Card className="rounded-xl border border-line bg-[#FFF8E6] p-3">
        <CardContent>
          <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-primary">
            支出
          </div>
          <div className="flex items-center gap-2">
            <select aria-label="支出分类" value={expenseCategory} onChange={(e) => setExpenseCategory(e.target.value)} className="h-11 w-[78px] shrink-0 rounded-xl border border-line bg-white px-1.5 text-sm text-ink sm:w-24">
              {EXPENSE_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
            <Input
              value={expenseText}
              onChange={(e) => {
                setExpenseText(e.target.value);
                if (entryMessage?.type === "expense") setEntryMessage(null);
              }}
              onEnterSubmit={() => addRecord("expense", expenseText)}
              enterKeyHint="done"
              aria-label="支出内容"
              placeholder="午餐5 晚餐10"
              className="min-w-0 flex-1"
            />
            <Button
              variant="accent"
              className="h-11 shrink-0 px-4"
              onClick={() => addRecord("expense", expenseText)}
              disabled={expensePreview <= 0 || addingType !== null}
            >
              保存
            </Button>
          </div>
          {entryMessage?.type === "expense" && <p className="mt-1.5 text-xs text-ink-soft" role="status">{entryMessage.text}</p>}

          <FoldList
            className="mt-4"
            startCollapsed
            startCollapsedShowAll
            items={viewExpense}
            title={
              <p className="mb-3 px-1 text-sm font-medium text-primary">
                支出记录（{viewMonth} · {viewExpense.length}）
              </p>
            }
            empty={
              <p className="py-2 text-center text-[13px] text-ink-faint">
                该月还没有支出记录
              </p>
            }
            renderItem={(r) => (
              <Card key={r.id}>
                <CardContent>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">
                        <CategoryTag record={r} />
                        支出 {r.amount} 元
                        {r.isSpecial && <span className="ml-2 rounded-md bg-[#F4E8D8] px-1.5 py-0.5 text-[10px] font-normal text-[#9A7047]">专项</span>}
                        {r.note && (
                          <span className="ml-2 text-xs font-normal text-ink-faint">
                            ｜备注：{r.note}
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 tabular text-[11px] text-ink-faint">
                        {r.date}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(r)}
                        aria-label={`修改支出：${r.amount} 元`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-ink-faint transition duration-200 hover:bg-line/50 hover:text-primary"
                      >
                        <Pencil className="h-3.5 w-3.5" /> 修改
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRecord(r.id)}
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
        </CardContent>
      </Card>

      {/* 收入大框 */}
      <Card className="rounded-xl border border-line bg-[#FDF0F2] p-3">
        <CardContent>
          <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-primary">
            收入
          </div>
          <div className="flex items-center gap-2">
            <select aria-label="收入分类" value={incomeCategory} onChange={(e) => setIncomeCategory(e.target.value)} className="h-11 w-[78px] shrink-0 rounded-xl border border-line bg-white px-1.5 text-sm text-ink sm:w-24">
              {INCOME_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
            <Input
              value={incomeText}
              onChange={(e) => {
                setIncomeText(e.target.value);
                if (entryMessage?.type === "income") setEntryMessage(null);
              }}
              onEnterSubmit={() => addRecord("income", incomeText)}
              enterKeyHint="done"
              aria-label="收入内容"
              placeholder="红包10 / 10"
              className="min-w-0 flex-1"
            />
            <Button
              variant="accent"
              className="h-11 shrink-0 px-4"
              onClick={() => addRecord("income", incomeText)}
              disabled={incomePreview <= 0 || addingType !== null}
            >
              保存
            </Button>
          </div>
          {entryMessage?.type === "income" && <p className="mt-1.5 text-xs text-ink-soft" role="status">{entryMessage.text}</p>}

          <FoldList
            className="mt-4"
            startCollapsed
            startCollapsedShowAll
            items={viewIncome}
            title={
              <p className="mb-3 px-1 text-sm font-medium text-primary">
                收入记录（{viewMonth} · {viewIncome.length}）
              </p>
            }
            empty={
              <p className="py-2 text-center text-[13px] text-ink-faint">
                该月还没有收入记录
              </p>
            }
            renderItem={(r) => (
              <Card key={r.id}>
                <CardContent>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">
                        <CategoryTag record={r} />
                        收入 {r.amount} 元
                        {r.isSpecial && <span className="ml-2 rounded-md bg-[#F4E8D8] px-1.5 py-0.5 text-[10px] font-normal text-[#9A7047]">专项</span>}
                        {r.note && (
                          <span className="ml-2 text-xs font-normal text-ink-faint">
                            ｜备注：{r.note}
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 tabular text-[11px] text-ink-faint">
                        {r.date}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(r)}
                        aria-label={`修改收入：${r.amount} 元`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-ink-faint transition duration-200 hover:bg-line/50 hover:text-primary"
                      >
                        <Pencil className="h-3.5 w-3.5" /> 修改
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRecord(r.id)}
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
        </CardContent>
      </Card>

      {/* 记账日历 */}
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
              const day = dayMap[date];
              const isToday = date === todayKey();
              const isActive = date === detailDate;
              return (
                <button
                  key={date}
                  onClick={() => openDay(date)}
                  className={`relative flex h-11 min-w-0 flex-col items-center justify-center rounded-lg text-[11px] transition duration-200 ${
                    isActive
                      ? "bg-accent/20 font-semibold text-accent-dark"
                      : isToday
                      ? "bg-primary/15 font-semibold text-primary"
                      : "text-ink hover:bg-line/40"
                  }`}
                >
                  <span>{d}</span>
                  <span className="flex flex-col items-center leading-none">
                    {day?.income ? (
                      <span className="text-[9px] tabular text-[#C2554F]">
                        +{day.income}
                      </span>
                    ) : null}
                    {day?.expense ? (
                      <span className="text-[9px] tabular text-[#5E8C6A]">
                        -{day.expense}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 月度汇总（记账板块底部）：点按月份卡片即可切换查看该月条目 */}
      <Card>
        <CardContent>
          <div className="mb-1 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-sm font-medium text-primary">
              <CalendarDays className="h-4 w-4" /> 月度汇总
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftCursor(-1)}
                disabled={!canGoPrev}
                aria-label="更早一个月"
                className="flex h-7 w-7 items-center justify-center rounded-full text-ink-soft transition duration-200 hover:bg-line/50 disabled:cursor-not-allowed disabled:opacity-25 disabled:hover:bg-transparent"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftCursor(1)}
                disabled={!canGoNext}
                aria-label="更晚一个月"
                className="flex h-7 w-7 items-center justify-center rounded-full text-ink-soft transition duration-200 hover:bg-line/50 disabled:cursor-not-allowed disabled:opacity-25 disabled:hover:bg-transparent"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
          <p className="mb-2 text-[13px] text-ink-faint">
            点按下方月份卡片，即可切换列表查看该月条目；跨入新月份后本月统计重新累计，历史月份完整保留。
          </p>

          {monthBlock(
            cursorMonth,
            cursorMonth === curMonth ? `本月 · ${cursorMonth}` : cursorMonth,
            cursorTotals
          )}
          {monthBlock(
            cursorPrev,
            cursorPrev === prevMonth ? `上个月 · ${cursorPrev}` : cursorPrev,
            cursorPrevTotals
          )}
          {summaryDetailMonth && (
            <div className="mt-4 space-y-4 border-t border-line pt-4">
              <p className="text-sm font-medium text-ink">{summaryDetailMonth} 分类收支</p>
              {(["expense", "income"] as const).map((type) => {
                const rows = summaryRecords.filter((r) => r.type === type);
                const categories = type === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
                const names = [...categories, "未分类"].filter((name) => rows.some((r) => categoryOf(r) === name));
                return <section key={type} className="space-y-1.5" aria-label={type === "expense" ? "分类支出" : "分类收入"}>
                  <h3 className="text-xs font-medium text-ink-soft">{type === "expense" ? "支出" : "收入"} · {Math.round(rows.reduce((sum, r) => sum + r.amount, 0) * 100) / 100} 元</h3>
                  {names.length === 0 && <p className="text-xs text-ink-faint">暂无记录</p>}
                  {names.map((name) => {
                    const categoryRows = rows.filter((r) => categoryOf(r) === name);
                    const key = `${type}:${name}`;
                    const open = expandedCategory === key;
                    return <div key={key} className="rounded-lg border border-line bg-card/70">
                      <button type="button" aria-expanded={open} onClick={() => setExpandedCategory(open ? null : key)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-ink">
                        <span><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: CATEGORY_COLORS[name].color }} />{name} <span className="text-xs text-ink-faint">{categoryRows.length} 笔</span></span>
                        <span className="tabular">{Math.round(categoryRows.reduce((sum, r) => sum + r.amount, 0) * 100) / 100} 元 <span className="text-ink-faint">{open ? "−" : "+"}</span></span>
                      </button>
                      {open && <ul className="border-t border-line px-3 py-1">{categoryRows.map((r) => <li key={r.id} className="flex justify-between gap-3 py-1.5 text-xs text-ink-soft"><span className="min-w-0 truncate">{r.date} · {r.note || (type === "expense" ? "支出" : "收入")}</span><span className="shrink-0 tabular">{r.amount} 元</span></li>)}</ul>}
                    </div>;
                  })}
                </section>;
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 点击某天：弹窗显示当天所有记账记录与原始备注 */}
      {detailDate && (
        <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
          <div
            className="absolute inset-0 bg-black/30"
            onClick={() => setDetailDate(null)}
          />
          <div className="relative z-10 flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-card shadow-soft md:rounded-xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h3 className="text-base font-semibold text-ink">{detailDate} 记账</h3>
              <button
                onClick={() => setDetailDate(null)}
                aria-label="关闭"
                className="flex h-8 w-8 items-center justify-center rounded-full text-ink-soft hover:bg-line/50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto px-5 py-4">
              {detailRecords.length === 0 ? (
                <p className="py-6 text-center text-sm text-ink-faint">当天无记账记录</p>
              ) : (
                <ul className="space-y-2">
                  {detailRecords.map((r) => (
                    <li
                      key={r.id}
                      className="flex items-start justify-between gap-2 rounded-xl bg-line/30 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm text-ink">
                          <CategoryTag record={r} />
                          <span className={r.type === "income" ? "text-[#C2554F]" : "text-[#5E8C6A]"}>
                            {r.type === "income" ? "收入" : "支出"} {r.amount} 元
                          </span>
                          {r.isSpecial && <span className="ml-2 rounded-md bg-[#F4E8D8] px-1.5 py-0.5 text-[10px] text-[#9A7047]">专项</span>}
                        </p>
                        {r.note && (
                          <p className="mt-0.5 text-[13px] text-ink-soft">{r.note}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void toggleSpecial(r)}
                          aria-pressed={r.isSpecial === true}
                          aria-label={r.isSpecial ? "恢复计入收支" : "标记为专项"}
                          className={`inline-flex h-7 items-center rounded-lg px-2 text-xs transition duration-200 ${r.isSpecial ? "bg-[#F4E8D8] text-[#9A7047]" : "text-ink-faint hover:bg-line/50 hover:text-primary"}`}
                        >
                          {r.isSpecial ? "专项" : "设专项"}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          aria-label={`修改${r.type === "income" ? "收入" : "支出"}：${r.amount} 元`}
                          className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs text-ink-faint transition duration-200 hover:bg-line/50 hover:text-primary"
                        >
                          <Pencil className="h-3.5 w-3.5" /> 修改
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRecord(r.id)}
                          aria-label="删除"
                          className="flex h-7 w-7 items-center justify-center rounded-full text-ink-faint transition duration-200 hover:bg-line/50 hover:text-red-500"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      <Sheet
        open={editingRecord != null}
        onClose={() => setEditingRecord(null)}
        title="修改记账"
      >
        <div className="space-y-4">
          <div>
            <Label>类型</Label>
            <div className="grid grid-cols-2 gap-2">
              {(["expense", "income"] as const).map((type) => {
                const selected = editType === type;
                const label = type === "expense" ? "支出" : "收入";
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setEditType(type);
                      setEditCategory("");
                    }}
                    aria-pressed={selected}
                    className={`h-10 rounded-xl border text-sm transition ${
                      selected
                        ? "border-primary bg-primary text-white"
                        : "border-line bg-background text-ink-soft"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <Label htmlFor="account-edit-category">分类</Label>
            <select
              id="account-edit-category"
              value={editCategory}
              onChange={(event) => setEditCategory(event.target.value)}
              className="h-11 w-full rounded-xl border border-line bg-background px-3 text-sm text-ink"
            >
              <option value="">未分类</option>
              {(editType === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((category) => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
          </div>
          <div>
            <Label>金额</Label>
            <Input
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              value={editAmount}
              onChange={(event) => setEditAmount(event.target.value)}
              onEnterSubmit={saveEdit}
              enterKeyHint="done"
              placeholder="0.00"
            />
          </div>
          <div>
            <Label>描述 / 备注</Label>
            <Input
              value={editNote}
              onChange={(event) => setEditNote(event.target.value)}
              onEnterSubmit={saveEdit}
              enterKeyHint="done"
              placeholder="这笔收支的说明"
              maxLength={160}
            />
          </div>
          <div>
            <Label>日期</Label>
            <Input
              type="date"
              value={editDate}
              onChange={(event) => setEditDate(event.target.value)}
            />
          </div>
          <Button
            variant="accent"
            className="w-full"
            onClick={saveEdit}
            disabled={
              editSaving ||
              !editDate ||
              !Number.isFinite(Number(editAmount)) ||
              Number(editAmount) <= 0
            }
          >
            {editSaving ? "保存中…" : "保存修改"}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
