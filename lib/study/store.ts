import { db } from "../db/db";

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
  font?: string;
  readerSize?: number;
  readerTheme?: "paper" | "night" | "green";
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
export async function deleteStudyDocuments(ids: string[]) {
  await db.transaction("rw", db.settings, async () => {
    await db.settings.where("key").anyOf(ids.map(id => prefix + id)).delete();
  });
}
export function newStudyDocument(kind: StudyKind, theme: number, parentId?: string): StudyDocument {
  return { id: crypto.randomUUID(), kind, parentId, title: "", text: "", theme, order: Date.now(), updatedAt: Date.now() };
}
export async function fileToBase64(file: File): Promise<string> {
  const buffer = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < buffer.length; i += 0x8000) binary += String.fromCharCode(...buffer.subarray(i, i + 0x8000));
  return btoa(binary);
}
export function base64ToBuffer(encoded: string): ArrayBuffer {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}
