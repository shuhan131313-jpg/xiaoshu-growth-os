import { db } from "../db/db";
import { todayKey } from "../utils";

// Keep legacy book records readable in existing JSON backups even though the reader UI is gone.
export type StudyKind = "book" | "manuscript" | "chapter" | "fragmentBook" | "fragment" | "note" | "gallery";
export interface StudyDocument {
  id: string;
  kind: StudyKind;
  parentId?: string;
  title: string;
  text: string;
  theme: number;
  order: number;
  updatedAt: number;
  deleted?: boolean;
  format?: "txt" | "epub";
  fileBase64?: string;
  location?: string;
  scene?: string;
  backgroundId?: string;
  font?: string;
  writerSize?: number;
  readerSize?: number;
  readerTheme?: "paper" | "night" | "green";
}
const prefix = "study:document:";
const writingPrefix = "study:writing-day:";
const visibleLength = (text: string) => Array.from(text.replace(/\s/g, "")).length;

/** 只记录当天新增的正文字符，旧作品原有文字不算作今天写的。 */
export async function studyWritingCounts(dates: string[]): Promise<Record<string, number>> {
  const rows = await db.settings.where("key").anyOf(dates.map(date => writingPrefix + date)).toArray();
  return Object.fromEntries(rows.map(row => [row.key.slice(writingPrefix.length), Number(row.value) || 0]));
}
export async function studyDocuments(): Promise<StudyDocument[]> {
  return (await db.settings.where("key").startsWith(prefix).toArray()).map(row => row.value as StudyDocument);
}
export async function saveStudyDocument(document: StudyDocument) {
  await db.transaction("rw", db.settings, async () => {
    const key = prefix + document.id;
    const row = await db.settings.where("key").equals(key).first();
    const previousText = (row?.value as StudyDocument | undefined)?.text ?? "";
    const added = Math.max(0, visibleLength(document.text) - visibleLength(previousText));
    if (row) await db.settings.update(row.id!, { value: document });
    else await db.settings.add({ key, value: document });
    if (added && (document.kind === "chapter" || document.kind === "fragment" || document.kind === "manuscript" || document.kind === "fragmentBook")) {
      const dayKey = writingPrefix + todayKey();
      const day = await db.settings.where("key").equals(dayKey).first();
      if (day) await db.settings.update(day.id!, { value: (Number(day.value) || 0) + added });
      else await db.settings.add({ key: dayKey, value: added });
    }
  });
  if (typeof window !== "undefined") window.dispatchEvent(new Event("study-writing-updated"));
}
export async function deleteStudyDocuments(ids: string[]) {
  await db.transaction("rw", db.settings, async () => {
    await db.settings.where("key").anyOf(ids.map(id => prefix + id)).delete();
  });
}
export function newStudyDocument(kind: StudyKind, theme: number, parentId?: string): StudyDocument {
  return { id: crypto.randomUUID(), kind, parentId, title: "", text: "", theme, order: Date.now(), updatedAt: Date.now() };
}
