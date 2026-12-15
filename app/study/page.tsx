"use client";

import { useEffect, useRef, useState } from "react";
import { newStudyDocument, saveStudyDocument, studyDocuments, type StudyDocument, type StudyKind } from "@/lib/study/store";
import { nextTheme, STUDY_THEMES } from "@/lib/study/themes";
import "./study.css";

const spaces: [StudyKind, string][] = [["book", "藏书室"], ["manuscript", "我的作品"], ["fragment", "随笔手札"], ["note", "阅读笔记"]];
export default function StudyPage() {
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [space, setSpace] = useState<StudyKind>("fragment");
  const [active, setActive] = useState<StudyDocument | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("正在打开书房…");
  const [trash, setTrash] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [fontSize, setFontSize] = useState(20);
  const queue = useRef(Promise.resolve());
  const pending = useRef(0);
  useEffect(() => { studyDocuments().then(rows => { setDocuments(rows); setStatus("已保存"); }).catch(() => setStatus("读取失败，请刷新重试")); }, []);
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => { if (pending.current) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, []);
  function persist(document: StudyDocument) {
    setDocuments(rows => [...rows.filter(row => row.id !== document.id), document]);
    setStatus("保存中…"); pending.current++;
    queue.current = queue.current.catch(() => {}).then(() => saveStudyDocument(document)).then(() => setStatus("已保存"), () => setStatus("保存失败，请保留页面并导出文字备份")).finally(() => { pending.current--; });
  }
  function edit(patch: Partial<StudyDocument>) {
    if (!active) return;
    const document = { ...active, ...patch, updatedAt: Date.now() };
    setActive(document); persist(document);
  }
  function create(kind = space, parentId?: string) {
    const parent = documents.find(row => row.id === parentId);
    const document = newStudyDocument(kind, parent?.theme ?? nextTheme(documents.map(row => row.theme)), parentId);
    persist(document); setActive(document);
  }
  function exportText(markdown: boolean) {
    if (!active) return;
    const chapters = documents.filter(row => row.parentId === active.id && !row.deleted).sort((a,b) => a.order-b.order);
    const parts = [active, ...chapters];
    const text = parts.map(row => `${markdown ? "# " : ""}${row.title}\n\n${row.text}`).join("\n\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `${active.title || "未命名"}.${markdown ? "md" : "txt"}`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function importText(file?: File) {
    if (!file) return;
    if (!/\.txt$/i.test(file.name)) { setStatus("当前导入入口支持 TXT；其他格式阅读器尚在接入"); return; }
    try { const document = newStudyDocument("book", nextTheme(documents.map(row => row.theme))); document.title = file.name.replace(/\.txt$/i, ""); document.text = await file.text(); persist(document); setActive(document); } catch { setStatus("文件读取失败"); }
  }
  const theme = STUDY_THEMES[active?.theme ?? 0] || STUDY_THEMES[0];
  const parentId = active?.kind === "chapter" ? active.parentId : active?.id;
  const chapters = documents.filter(row => row.parentId === parentId && !row.deleted).sort((a,b) => a.order-b.order);
  return <section className={`study ${immersive ? "study-immersive" : ""}`}>
    {!immersive && <header className="study-header"><small>A ROOM OF ONE’S OWN</small><h1>书房 <i>THE STUDY</i></h1><p>留一盏灯，给尚未写下的句子。</p><nav>{spaces.map(([key, label]) => <button key={key} aria-pressed={space === key} onClick={() => { setSpace(key); setActive(null); setTrash(false); }}>{label}</button>)}<button onClick={() => { setTrash(!trash); setActive(null); }}>回收站</button></nav></header>}
    <div className="study-tools"><span role="status">{status}</span>{active && <><button onClick={() => setActive(null)}>返回收藏</button><button onClick={() => setImmersive(!immersive)}>{immersive ? "退出沉浸" : "沉浸"}</button></>}</div>
    {!active ? <><div className="study-tools"><input aria-label="搜索书房" placeholder="在文字中寻找…" value={query} onChange={e => setQuery(e.target.value)} /><button onClick={() => create()}>＋ 新建</button>{space === "book" && <label>导入 TXT<input type="file" accept=".txt" onChange={e => void importText(e.target.files?.[0])} /></label>}</div><div className="study-wall">{documents.filter(row => !!row.deleted === trash && (trash || row.kind === space) && `${row.title}\n${row.text}`.includes(query)).sort((a,b) => b.updatedAt-a.updatedAt).map(row => { const t = STUDY_THEMES[row.theme] || STUDY_THEMES[0]; return <button key={row.id} className={`study-card study-${t.layout}`} style={{ background: t.paper, color: t.ink, fontFamily: t.font }} onClick={() => setActive(row)}><small>{t.mark}</small><h2>{row.title || "无题"}</h2><p>{row.text.slice(0, 220) || "在这里，写下第一句话。"}</p><span>✧</span></button>; })}</div></> : <>
      {!immersive && <div className="study-tools"><button onClick={() => edit({ theme: nextTheme(documents.map(row => row.theme), active.theme) })}>换个设计</button><label>字号 <input type="number" min="14" max="40" value={fontSize} onChange={e => setFontSize(Math.max(14, Math.min(40, Number(e.target.value))))} /></label><button onClick={() => exportText(false)}>TXT</button><button onClick={() => exportText(true)}>Markdown</button><button onClick={() => { if (active.deleted || confirm("移入回收站？可以恢复。")) edit({ deleted: !active.deleted }); }}>{active.deleted ? "恢复" : "移入回收站"}</button></div>}
      {(active.kind === "manuscript" || active.kind === "chapter") && <aside className="study-tools"><button onClick={() => create("chapter", parentId)}>＋ 章节</button>{chapters.map(chapter => <button key={chapter.id} onClick={() => setActive(chapter)}>{chapter.title || "未命名章节"}</button>)}</aside>}
      <article className={`study-page study-${theme.layout}`} style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, borderColor: theme.accent }}>
        <small>{theme.mark}</small><input aria-label="作品标题" placeholder="无题" value={active.title} onChange={e => edit({ title: e.target.value })} />
        <textarea aria-label="正文" placeholder="从一句话开始。" value={active.text} style={{ fontSize, height: "auto" }} ref={node => { if (node) { node.style.height = "auto"; node.style.height = `${Math.max(400, node.scrollHeight)}px`; } }} onChange={e => edit({ text: e.target.value })} />
        <footer>{Array.from(active.text.replace(/\s/g, "")).length} 字 · {theme.name}</footer>
      </article>
    </>}
  </section>;
}
