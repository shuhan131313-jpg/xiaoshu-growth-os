"use client";

import { Pencil, Trash2 } from "lucide-react";
import type { FoodRecord } from "@/lib/db/db";
import { formatFoodTime } from "@/lib/food-rules";
import { foodSupplementFieldForContent } from "@/lib/food";
import { FOOD_SUPPLEMENT_COLORS } from "@/lib/food-supplement-colors";

interface FoodRecordListProps {
  records: FoodRecord[];
  onEdit: (record: FoodRecord) => void;
  onDelete: (record: FoodRecord) => void;
}

export function FoodRecordList({ records, onEdit, onDelete }: FoodRecordListProps) {
  return (
    <div className="divide-y divide-line">
      {records.map((record) => (
        <article key={record.id ?? `${record.createdAt}-${record.content}`} className="flex items-center gap-3 py-3.5">
          <time className="tabular w-11 shrink-0 text-xs text-ink-faint">
            {formatFoodTime(record.createdAt)}
          </time>
          <div className="min-w-0 flex-1">
            <button type="button" onClick={() => onEdit(record)} className="break-words text-left text-sm hover:text-primary">
              <span className={`inline rounded-lg border px-2 py-1 transition ${foodSupplementFieldForContent(record.content) ? "" : record.isUnplanned
                ? "border-[#E8C7C3] bg-[#FBEEEC] text-[#8D514C]"
                : "border-[#CFE1D3] bg-[#F0F7F1] text-[#4F7659]"}`}
                style={(() => {
                  const field = foodSupplementFieldForContent(record.content);
                  const colors = field ? FOOD_SUPPLEMENT_COLORS[field] : null;
                  return colors ? { borderColor: colors.border, backgroundColor: colors.base, color: colors.text } : undefined;
                })()}>
                {record.content}
              </span>
            </button>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(record)}
              aria-label={`编辑 ${record.content}`}
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-faint transition hover:bg-line/60 hover:text-primary"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(record)}
              aria-label={`删除 ${record.content}`}
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-faint transition hover:bg-[#F4EEE5] hover:text-[#866C4E]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
