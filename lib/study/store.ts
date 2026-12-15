import { db } from "../db/db";

export type StudyKind = "book" | "manuscript" | "chapter" | "fragment" | "note" | "gallery";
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
}
const prefix = "study:document:";
export async function studyDocuments(): Promise<StudyDocument[]> {
  return (await db.settings.where("key").startsWith(prefix).toArray()).map(row => row.value as StudyDocument);
}
export async function saveStudyDocument(document: StudyDocument) {
  await db.transaction("rw", db.settings, async () => {
    const key = prefix + document.id;
    const row = await db.settings.where("key").equals(key).first();
    if (row) await db.settings.update(row.id!, { value: document });
    else await db.settings.add({ key, value: document });
  });
}
export function newStudyDocument(kind: StudyKind, theme: number, parentId?: string): StudyDocument {
  return { id: crypto.randomUUID(), kind, parentId, title: "", text: "", theme, order: Date.now(), updatedAt: Date.now() };
}
