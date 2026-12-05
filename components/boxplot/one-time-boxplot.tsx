"use client";

import { useEffect, useMemo, useState, type ClipboardEvent } from "react";
import { Check, ChevronDown, ClipboardPaste, Copy, RotateCcw } from "lucide-react";
import {
  BOXPLOT_GROUP_PALETTE,
  type BoxplotPalette,
} from "@/lib/boxplot-palette";
import {
  computeCLD,
  computeMeanSd,
  computeStats,
  flattenBatchValues,
  parseBatchValues,
  parseGroupCells,
  parsePastedNumbers,
  type MeanSd,
} from "@/lib/boxplot-analysis";

const GROUPS = ["Sham", "OVX", "E2", "WM48-H", "WM48-L"] as const;
const AXIS_LABELS = ["SHAM", "OVX", "PC", "LRH", "LRL"] as const;
const GROUP_PALETTE_INDEX = [0, 1, 2, 8, 9] as const;
const SLOTS = 7;
const DATA_KEY = "boxplot.one-time-data.v1";

interface DisplaySettings {
  boxTitle: string;
  boxUnit: string;
  barTitle: string;
  barUnit: string;
}

function emptyData() {
  return GROUPS.map(() => Array.from({ length: SLOTS }, () => ""));
}

function readSettings(): DisplaySettings {
  const fallback = { boxTitle: "", boxUnit: "", barTitle: "", barUnit: "" };
  if (typeof window === "undefined") return fallback;
  try {
    const value = JSON.parse(window.localStorage.getItem(DATA_KEY) ?? "null") as Partial<DisplaySettings> | null;
    return {
      boxTitle: typeof value?.boxTitle === "string" ? value.boxTitle : "",
      boxUnit: typeof value?.boxUnit === "string" ? value.boxUnit : "",
      barTitle: typeof value?.barTitle === "string" ? value.barTitle : "",
      barUnit: typeof value?.barUnit === "string" ? value.barUnit : "",
    };
  } catch {
    return fallback;
  }
}

function labelLines(label: string): string[] {
  return label.length > 7 ? [label.slice(0, 7), label.slice(7)] : [label];
}

function paletteAt(index: number): BoxplotPalette {
  return BOXPLOT_GROUP_PALETTE[GROUP_PALETTE_INDEX[index]];
}

function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  return copied ? Promise.resolve() : Promise.reject(new Error("clipboard unavailable"));
}

export function OneTimeBoxplot() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<string[][]>(() => emptyData());
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteErrors, setPasteErrors] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [copyFallback, setCopyFallback] = useState("");
  const [copiedGroup, setCopiedGroup] = useState<number | null>(null);
  const [copiedStats, setCopiedStats] = useState(false);
  const [boxTitle, setBoxTitle] = useState(() => readSettings().boxTitle);
  const [boxUnit, setBoxUnit] = useState(() => readSettings().boxUnit);
  const [barTitle, setBarTitle] = useState(() => readSettings().barTitle);
  const [barUnit, setBarUnit] = useState(() => readSettings().barUnit);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(DATA_KEY, JSON.stringify({ boxTitle, boxUnit, barTitle, barUnit } satisfies DisplaySettings));
  }, [boxTitle, boxUnit, barTitle, barUnit]);

  const setCell = (group: number, slot: number, value: string) => {
    setData((current) => current.map((row, rowIndex) => rowIndex === group
      ? row.map((cell, cellIndex) => cellIndex === slot ? value : cell)
      : row));
  };

  const reset = () => {
    setData(emptyData());
    setPasteText("");
    setPasteErrors([]);
    setCopyFallback("");
    setMessage("已清空一次性数据");
  };

  const copyGroup = async (group: number) => {
    const text = (data[group] ?? []).map((value) => value.trim()).filter(Boolean).join("\n");
    if (!text) return;
    try {
      await copyText(text);
      setCopiedGroup(group);
      setTimeout(() => setCopiedGroup((current) => current === group ? null : current), 1500);
    } catch {
      setMessage("本组复制失败，请手动选择输入框内容");
    }
  };

  const checkPaste = () => {
    const result = parseBatchValues(pasteText);
    const errors = result.errors.slice();
    if (!errors.length && result.values.length !== GROUPS.length * SLOTS) {
      setMessage(`已解析 ${result.values.length} 个位置，预期 ${GROUPS.length * SLOTS} 个，请确认后再填入`);
    } else {
      setMessage(errors.length ? "请先修正粘贴数据中的错误" : `已解析 ${result.values.length} 个位置，数量正确`);
    }
    setPasteErrors(errors);
    return result;
  };

  const confirmPaste = () => {
    const result = parseBatchValues(pasteText);
    setPasteErrors(result.errors);
    if (result.errors.length || result.values.length > GROUPS.length * SLOTS) return;
    setData(GROUPS.map((_, groupIndex) => Array.from({ length: SLOTS }, (_, slotIndex) => {
      const value = result.values[groupIndex * SLOTS + slotIndex];
      return value == null ? "" : String(value);
    })));
    setPasteOpen(false);
    setPasteText("");
    setMessage(`已填入 ${result.values.length} 个位置`);
  };

  const copyAll = async () => {
    const text = flattenBatchValues(data, SLOTS);
    try {
      await copyText(text);
      setCopyFallback("");
      setMessage(`已复制全部 ${GROUPS.length * SLOTS} 个位置`);
    } catch {
      setCopyFallback(text);
      setMessage("剪贴板不可用，请使用下方文本框手动复制");
    }
  };

  const handlePaste = (group: number, event: ClipboardEvent<HTMLInputElement>) => {
    const values = parsePastedNumbers(event.clipboardData.getData("text"));
    if (!values.length) return;
    event.preventDefault();
    setData((current) => current.map((row, rowIndex) => rowIndex === group
      ? row.map((cell, slotIndex) => values[slotIndex] == null ? cell : String(values[slotIndex]))
      : row));
  };

  const parsed = useMemo(() => data.map(parseGroupCells), [data]);
  const stats = useMemo(() => parsed.map((values) => values.length ? computeStats(values) : null), [parsed]);
  const meanSd = useMemo<(MeanSd | null)[]>(() => parsed.map(computeMeanSd), [parsed]);
  const cld = useMemo(() => computeCLD(meanSd), [meanSd]);
  const domain = useMemo(() => {
    const values = parsed.flat();
    if (!values.length) return { min: 0, max: 1 };
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = (max - min) * 0.08 || Math.abs(max) * 0.1 || 1;
    return { min: min - pad, max: max + pad };
  }, [parsed]);
  const barDomain = useMemo(() => {
    const values: number[] = [];
    meanSd.forEach((value) => {
      if (!value) return;
      values.push(value.mean - (value.sd ?? 0), value.mean + (value.sd ?? 0));
    });
    if (!values.length) return { min: 0, max: 1 };
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = (max - min) * 0.1 || Math.abs(max) * 0.1 || 1;
    return { min: min - pad, max: max + pad };
  }, [meanSd]);
  const meanSdText = useMemo(() => GROUPS.map((_, index) => {
    const value = meanSd[index];
    const label = AXIS_LABELS[index];
    if (!value) return `${label}\t—`;
    if (value.sd == null) return `${label}\t样本不足(n=1)`;
    return `${label}\t${value.mean.toFixed(2)} ± ${value.sd.toFixed(2)}`;
  }).join("\n"), [meanSd]);

  const copyMeanSd = async () => {
    try {
      await copyText(meanSdText);
      setCopiedStats(true);
      setTimeout(() => setCopiedStats(false), 1500);
    } catch {
      setMessage("均值 ± 标准差复制失败，请手动选择下方文本");
    }
  };

  const W = 760;
  const H = 400;
  const M = { left: 52, right: 18, top: 18, bottom: 70 };
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  const slot = plotW / GROUPS.length;
  const boxW = Math.min(slot * 0.5, 48);
  const yOf = (value: number) => M.top + (1 - (value - domain.min) / (domain.max - domain.min)) * plotH;
  const yTicks = Array.from({ length: 5 }, (_, index) => domain.min + ((domain.max - domain.min) * index) / 4);
  const hasAny = parsed.some((values) => values.length > 0);
  const BW = 760;
  const BH = 400;
  const BM = { left: 52, right: 18, top: 18, bottom: 70 };
  const barPlotW = BW - BM.left - BM.right;
  const barPlotH = BH - BM.top - BM.bottom;
  const barSlot = barPlotW / GROUPS.length;
  const barW = Math.min(barSlot * 0.5, 48);
  const barYOf = (value: number) => BM.top + (1 - (value - barDomain.min) / (barDomain.max - barDomain.min)) * barPlotH;
  const barTicks = Array.from({ length: 5 }, (_, index) => barDomain.min + ((barDomain.max - barDomain.min) * index) / 4);
  const barHasAny = meanSd.some(Boolean);

  return (
    <section className="mt-6 rounded-xl border border-line bg-card shadow-card" aria-label="一次性五组箱型图">
      <button type="button" onClick={() => setOpen((current) => !current)} className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left sm:px-5">
        <span>
          <span className="block text-sm font-medium text-primary">一次性五组箱型图</span>
          <span className="mt-1 block text-xs text-ink-faint">Sham · OVX · E2 · WM48-H · WM48-L · 每组 7 个位置</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-ink-faint transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && <div className="border-t border-line px-4 pb-5 pt-4 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-ink-soft">一次性测量数据独立于上方 10 组数据；空位可留空，作图和统计时 0 会按现有规则忽略。</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => { setPasteOpen(true); setPasteErrors([]); setMessage(""); }} className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink-soft hover:border-primary/40 hover:text-primary"><ClipboardPaste className="h-3.5 w-3.5" />一键粘贴</button>
            <button type="button" onClick={() => void copyAll()} className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink-soft hover:border-primary/40 hover:text-primary"><Copy className="h-3.5 w-3.5" />一键复制</button>
            <button type="button" onClick={reset} className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink-soft hover:border-primary/40 hover:text-primary"><RotateCcw className="h-3.5 w-3.5" />清空</button>
          </div>
        </div>

        {pasteOpen && <section className="mt-3 rounded-lg border border-line bg-surface p-3" aria-label="一次性五组批量粘贴">
          <div className="flex items-center justify-between gap-2"><p className="text-xs font-medium text-primary">粘贴 5 组数据（共 35 个位置）</p><button type="button" onClick={() => setPasteOpen(false)} className="text-xs text-ink-faint hover:text-primary">取消</button></div>
          <textarea value={pasteText} onChange={(event) => { setPasteText(event.target.value); setPasteErrors([]); setMessage(""); }} rows={5} placeholder="按 Sham、OVX、E2、WM48-H、WM48-L 顺序，每行一个数字，也支持 Tab" className="mt-2 w-full rounded-lg border border-line bg-card p-3 font-mono text-xs leading-5 text-ink outline-none focus:border-primary/50" />
          {pasteText.trim() && pasteErrors.length === 0 && (() => { const count = parseBatchValues(pasteText).values.length; return count !== GROUPS.length * SLOTS ? <p className="mt-2 rounded-md bg-[#FFF7E6] px-2 py-1.5 text-[11px] text-[#806B20]">当前解析到 {count} 个位置，预期 35 个；确认前请检查顺序和数量。</p> : null; })()}
          <div className="mt-2 flex flex-wrap gap-2"><button type="button" onClick={checkPaste} className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs text-ink-soft hover:border-primary/40 hover:text-primary">检查数据</button><button type="button" onClick={confirmPaste} disabled={!pasteText.trim() || pasteErrors.length > 0} className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs text-white disabled:opacity-40"><Check className="h-3.5 w-3.5" />确认填入</button><button type="button" onClick={() => { setPasteText(""); setPasteErrors([]); setMessage(""); }} className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs text-ink-soft hover:border-primary/40 hover:text-primary"><RotateCcw className="h-3.5 w-3.5" />清除</button></div>
          {pasteErrors.length > 0 && <div className="mt-2 rounded-md bg-red-50 px-2 py-1.5 text-[11px] leading-5 text-red-700">{pasteErrors.slice(0, 4).map((error) => <p key={error}>{error}</p>)}</div>}
          {pasteText.trim() && pasteErrors.length === 0 && (() => { const result = parseBatchValues(pasteText); return result.values.length ? <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">{GROUPS.map((group, index) => <div key={group} className="rounded-md bg-card p-2 text-[10px] text-ink-soft"><p className="font-medium text-primary">{group}</p><p className="mt-1 break-all font-mono">{Array.from({ length: SLOTS }, (_, slotIndex) => result.values[index * SLOTS + slotIndex] ?? "—").join(" · ")}</p></div>)}</div> : null; })()}
        </section>}
        {copyFallback && <textarea readOnly value={copyFallback} onFocus={(event) => event.currentTarget.select()} rows={5} className="mt-3 w-full rounded-lg border border-line bg-surface p-3 font-mono text-xs leading-5 text-ink" aria-label="一次性五组全部数据复制备用文本" />}
        {message && <p className="mt-2 text-xs text-ink-soft">{message}</p>}

        <div className="mt-4 flex flex-nowrap gap-3 overflow-x-auto pb-2">
          {GROUPS.map((group, index) => <div key={group} className="flex w-28 shrink-0 flex-col rounded-lg border border-line bg-surface p-2.5">
            <p className="mb-2 text-center text-xs font-medium text-primary">{group}</p>
            {Array.from({ length: SLOTS }, (_, slotIndex) => <input key={slotIndex} type="number" inputMode="decimal" value={data[index]?.[slotIndex] ?? ""} onChange={(event) => setCell(index, slotIndex, event.target.value)} onPaste={(event) => handlePaste(index, event)} placeholder={`#${slotIndex + 1}`} className="mb-1.5 h-8 w-full rounded-md border border-line bg-card px-1 text-center text-[12px] tabular text-ink outline-none focus:border-primary/50" />)}
            <p className="text-center text-[10px] text-ink-faint">已录入 {(data[index] ?? []).filter(Boolean).length}/{SLOTS}</p>
            <button type="button" onClick={() => void copyGroup(index)} disabled={!parsed[index]?.length} className="mt-1.5 inline-flex items-center justify-center gap-1 rounded-md border border-line bg-card px-1 py-1 text-[10px] text-ink-soft hover:border-primary/40 disabled:opacity-40"><Copy className="h-3 w-3" />{copiedGroup === index ? "已复制" : "复制本组"}</button>
          </div>)}
        </div>

        <div className="mt-4 rounded-lg border border-line bg-surface p-3">
          <div className="flex flex-wrap items-center gap-2"><input value={boxTitle} onChange={(event) => setBoxTitle(event.target.value)} placeholder="箱型图标题（可选）" aria-label="一次性箱型图标题" className="min-w-[180px] flex-1 rounded-md border border-transparent bg-transparent px-1 py-1 text-sm font-medium text-primary outline-none focus:border-primary/30 focus:bg-card" /><input value={boxUnit} onChange={(event) => setBoxUnit(event.target.value)} placeholder="单位（可选）" aria-label="一次性箱型图单位" className="w-36 rounded-md border border-transparent bg-transparent px-1 py-1 text-xs text-ink-faint outline-none focus:border-primary/30 focus:bg-card" /></div>
          <div className="mt-3 overflow-x-auto"><svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[640px]" role="img" aria-label="一次性五组箱型图">
            {yTicks.map((tick, index) => { const y = yOf(tick); return <g key={index}><line x1={M.left} y1={y} x2={W - M.right} y2={y} stroke="#E2E5EC" /><text x={M.left - 8} y={y + 3} textAnchor="end" fontSize={10} fill="#9AA1A8">{Number.isInteger(tick) ? tick : tick.toFixed(2)}</text></g>; })}
            <line x1={M.left} y1={M.top} x2={M.left} y2={M.top + plotH} stroke="#9AA1A8" /><line x1={M.left} y1={M.top + plotH} x2={W - M.right} y2={M.top + plotH} stroke="#9AA1A8" />
            {GROUPS.map((group, index) => { const cx = M.left + (index + 0.5) * slot; const stat = stats[index]; const palette = paletteAt(index); return <g key={group}><line x1={cx} y1={M.top + plotH} x2={cx} y2={M.top + plotH + 4} stroke="#9AA1A8" /><text x={cx} y={M.top + plotH + 18} textAnchor="middle" fontSize={10} fill="#666">{labelLines(AXIS_LABELS[index]).map((line, lineIndex) => <tspan key={lineIndex} x={cx} dy={lineIndex === 0 ? 0 : 12}>{line}</tspan>)}</text>{stat && <>{stat.values.length === 1 ? <circle cx={cx} cy={yOf(stat.q2)} r={3.5} fill={palette.stroke} /> : <><line x1={cx} y1={yOf(stat.q3)} x2={cx} y2={yOf(stat.whiskerHigh)} stroke={palette.stroke} strokeWidth={1.5} /><line x1={cx} y1={yOf(stat.q1)} x2={cx} y2={yOf(stat.whiskerLow)} stroke={palette.stroke} strokeWidth={1.5} /><line x1={cx - boxW / 3} y1={yOf(stat.whiskerHigh)} x2={cx + boxW / 3} y2={yOf(stat.whiskerHigh)} stroke={palette.stroke} strokeWidth={1.5} /><line x1={cx - boxW / 3} y1={yOf(stat.whiskerLow)} x2={cx + boxW / 3} y2={yOf(stat.whiskerLow)} stroke={palette.stroke} strokeWidth={1.5} /><rect x={cx - boxW / 2} y={yOf(stat.q3)} width={boxW} height={Math.max(1, yOf(stat.q1) - yOf(stat.q3))} fill={palette.fill} stroke={palette.stroke} strokeWidth={1.5} /><line x1={cx - boxW / 2} y1={yOf(stat.q2)} x2={cx + boxW / 2} y2={yOf(stat.q2)} stroke={palette.stroke} strokeWidth={2} /></>}{stat.outliers.map((value, outlierIndex) => <circle key={outlierIndex} cx={cx} cy={yOf(value)} r={3} fill={palette.stroke} stroke={palette.fill} strokeWidth={0.8} />)}</>}</g>; })}
            {!hasAny && <text x={W / 2} y={H / 2} textAnchor="middle" fontSize={13} fill="#9AA1A8">在上方输入数字，箱型图将实时生成</text>}
          </svg></div>
        </div>

        <div className="mt-4 rounded-lg border border-line bg-surface p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-medium text-primary">各组均值 ± 标准差</p><p className="mt-1 text-[11px] text-ink-faint">0 不参与统计；空组显示 —。</p></div><button type="button" onClick={() => void copyMeanSd()} className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs text-ink-soft hover:border-primary/40 hover:text-primary"><Copy className="h-3.5 w-3.5" />{copiedStats ? "已复制 ✓" : "复制全部"}</button></div><pre className="mt-2 overflow-x-auto whitespace-pre rounded-md border border-line bg-card p-2 font-mono text-[11px] leading-5 text-ink">{meanSdText}</pre></div>

        <div className="mt-4 rounded-lg border border-line bg-surface p-3"><div className="flex flex-wrap items-center gap-2"><input value={barTitle} onChange={(event) => setBarTitle(event.target.value)} placeholder="柱形图标题（可选）" aria-label="一次性柱形图标题" className="min-w-[180px] flex-1 rounded-md border border-transparent bg-transparent px-1 py-1 text-sm font-medium text-primary outline-none focus:border-primary/30 focus:bg-card" /><input value={barUnit} onChange={(event) => setBarUnit(event.target.value)} placeholder="单位（可选）" aria-label="一次性柱形图单位" className="w-36 rounded-md border border-transparent bg-transparent px-1 py-1 text-xs text-ink-faint outline-none focus:border-primary/30 focus:bg-card" /></div><div className="mt-3 overflow-x-auto"><svg viewBox={`0 0 ${BW} ${BH}`} className="w-full min-w-[640px]" role="img" aria-label="一次性五组均值标准差柱形图">
          {barTicks.map((tick, index) => { const y = barYOf(tick); return <g key={index}><line x1={BM.left} y1={y} x2={BW - BM.right} y2={y} stroke="#E2E5EC" /><text x={BM.left - 8} y={y + 3} textAnchor="end" fontSize={10} fill="#9AA1A8">{Number.isInteger(tick) ? tick : tick.toFixed(2)}</text></g>; })}
          <line x1={BM.left} y1={BM.top} x2={BM.left} y2={BM.top + barPlotH} stroke="#9AA1A8" /><line x1={BM.left} y1={BM.top + barPlotH} x2={BW - BM.right} y2={BM.top + barPlotH} stroke="#9AA1A8" />
          {GROUPS.map((group, index) => { const cx = BM.left + (index + 0.5) * barSlot; const value = meanSd[index]; const palette = paletteAt(index); return <g key={group}><line x1={cx} y1={BM.top + barPlotH} x2={cx} y2={BM.top + barPlotH + 4} stroke="#9AA1A8" /><text x={cx} y={BM.top + barPlotH + 18} textAnchor="middle" fontSize={10} fill="#666">{labelLines(AXIS_LABELS[index]).map((line, lineIndex) => <tspan key={lineIndex} x={cx} dy={lineIndex === 0 ? 0 : 12}>{line}</tspan>)}</text>{value && <><rect x={cx - barW / 2} y={barYOf(value.mean)} width={barW} height={Math.max(1, BM.top + barPlotH - barYOf(value.mean))} fill={palette.fill} stroke={palette.stroke} strokeWidth={1.5} />{value.sd != null && <><line x1={cx} y1={barYOf(value.mean + value.sd)} x2={cx} y2={barYOf(value.mean - value.sd)} stroke={palette.stroke} strokeWidth={2} /><line x1={cx - barW / 3} y1={barYOf(value.mean + value.sd)} x2={cx + barW / 3} y2={barYOf(value.mean + value.sd)} stroke={palette.stroke} strokeWidth={2} /><line x1={cx - barW / 3} y1={barYOf(value.mean - value.sd)} x2={cx + barW / 3} y2={barYOf(value.mean - value.sd)} stroke={palette.stroke} strokeWidth={2} /></>}{cld.labels[index] && <text x={cx} y={Math.max(BM.top + 6, barYOf(value.mean + (value.sd ?? 0)) - 12)} textAnchor="middle" fontSize={13} fontWeight={700} fill={palette.stroke}>{cld.labels[index]}</text>}</>}</g>; })}
          {!barHasAny && <text x={BW / 2} y={BH / 2} textAnchor="middle" fontSize={13} fill="#9AA1A8">在上方输入数字，柱形图将实时生成</text>}
        </svg></div>{cld.ok && <p className="mt-2 rounded-md bg-[#EDF2EF] px-2 py-1.5 text-[11px] text-ink-faint">柱顶字母为 Tukey HSD 显著性标注；相同字母表示组间差异不显著。</p>}{cld.error && <p className="mt-2 rounded-md bg-red-50 px-2 py-1.5 text-[11px] text-red-700">当前数据无法完成显著性分析，数据仍已保留。</p>}</div>
      </div>}
    </section>
  );
}
