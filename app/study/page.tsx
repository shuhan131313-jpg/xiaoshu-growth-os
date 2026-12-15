"use client";

import { useEffect, useRef, useState } from "react";
import { deleteStudyDocuments, fileToBase64, newStudyDocument, saveStudyDocument, studyDocuments, type StudyDocument, type StudyKind } from "@/lib/study/store";
import { nextTheme, STUDY_FONTS, STUDY_THEMES } from "@/lib/study/themes";
import { EpubReader } from "@/components/study/epub-reader";
import { StudyArt, STUDY_SCENES, type StudyScene } from "@/components/study/study-art";
import "lxgw-wenkai-webfont/lxgwwenkai-regular.css";
import "@fontsource/ma-shan-zheng/400.css";
import "@fontsource/zcool-kuaile/400.css";
import "@fontsource/vt323/400.css";
import "./study.css";
import "./reader.css";

const spaces: [StudyKind, string][] = [["book", "藏书室"], ["manuscript", "我的作品"], ["fragment", "随笔手札"]];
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
  const activeRef = useRef<StudyDocument | null>(null);
  activeRef.current = active;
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
    if (!activeRef.current) return;
    const document = { ...activeRef.current, ...patch, updatedAt: Date.now() };
    activeRef.current = document;
    setActive(document); persist(document);
  }
  function create(kind = space, parentId?: string) {
    const parent = documents.find(row => row.id === parentId);
    const document = newStudyDocument(kind, parent?.theme ?? nextTheme(documents.map(row => row.theme)), parentId);
    document.scene = parent?.scene || STUDY_THEMES[document.theme].scene;
    persist(document); setActive(document);
  }
  function permanentlyDelete() {
    if (!active || !confirm("彻底删除后无法恢复，确定删除？")) return;
    const ids = [active.id, ...documents.filter(row => row.parentId === active.id).map(row => row.id)];
    setStatus("正在彻底删除…");
    queue.current = queue.current.catch(() => {}).then(() => deleteStudyDocuments(ids)).then(() => {
      setDocuments(rows => rows.filter(row => !ids.includes(row.id)));
      setActive(null);
      setStatus("已彻底删除");
    }, () => setStatus("删除失败，请重试"));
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
    if (!/\.(txt|epub)$/i.test(file.name)) { setStatus("支持 TXT 和无 DRM 的 EPUB；AZW3/MOBI 尚未接入"); return; }
    try { const document = newStudyDocument("book", nextTheme(documents.map(row => row.theme))); document.title = file.name.replace(/\.(txt|epub)$/i, ""); document.format = /\.epub$/i.test(file.name) ? "epub" : "txt"; document.scene = STUDY_THEMES[document.theme].scene; if (document.format === "epub") { const ePub = (await import("epubjs")).default; const bytes = await file.arrayBuffer(); const source = ePub(bytes); try { await source.ready; await source.loaded.navigation; } finally { source.destroy(); } document.fileBase64 = await fileToBase64(file); } else document.text = await file.text(); persist(document); setActive(document); } catch (error) { setStatus(`导入失败：${error instanceof Error ? error.message : "文件无法读取或存储"}`); }
  }
  const theme = STUDY_THEMES[active?.theme ?? 0] || STUDY_THEMES[0];
  const parentId = active?.kind === "chapter" ? active.parentId : active?.id;
  const chapters = documents.filter(row => row.parentId === parentId && !row.deleted).sort((a,b) => a.order-b.order);
  return <section className={`study ${immersive ? "study-immersive" : ""}`}>
    {!immersive && <header className="study-header"><small>A ROOM OF ONE’S OWN</small><h1>书房 <i>THE STUDY</i></h1><p>留一盏灯，给尚未写下的句子。</p><nav>{spaces.map(([key, label]) => <button key={key} aria-pressed={space === key} onClick={() => { setSpace(key); setActive(null); setTrash(false); }}>{label}</button>)}<button onClick={() => { setTrash(!trash); setActive(null); }}>回收站</button></nav></header>}
    <div className="study-tools"><span role="status">{status}</span>{active && <><button onClick={() => setActive(null)}>返回收藏</button><button onClick={() => setImmersive(!immersive)}>{immersive ? "退出沉浸" : "沉浸"}</button></>}</div>
    {!active ? <><div className="study-tools"><input aria-label="搜索书房" placeholder="在文字中寻找…" value={query} onChange={e => setQuery(e.target.value)} />{!trash && <><button onClick={() => create()}>＋ 新建</button>{space === "book" && <label>导入 EPUB / TXT<input type="file" accept=".epub,.txt" onChange={e => { void importText(e.target.files?.[0]); e.target.value = ""; }} /></label>}</>}</div><div className="study-wall">{documents.filter(row => !!row.deleted === trash && (trash || row.kind === space) && `${row.title}\n${row.text}`.includes(query)).sort((a,b) => b.updatedAt-a.updatedAt).map(row => { const t = STUDY_THEMES[row.theme] || STUDY_THEMES[0]; return <button key={row.id} className={`study-card study-${t.layout}`} style={{ background: t.paper, color: t.ink, fontFamily: row.font || t.font }} onClick={() => setActive(row)}><StudyArt scene={(row.scene || t.scene) as StudyScene} /><small>{t.mark}</small><h2>{row.title || "无题"}</h2><p>{row.text.slice(0, 220) || (row.format === "epub" ? "一本等待翻开的书。" : "在这里，写下第一句话。")}</p><span>✧</span></button>; })}</div></> : <>
      {!immersive && <div className="study-tools"><button onClick={() => { const value = nextTheme(documents.map(row => row.theme), active.theme); edit({ theme: value, scene: STUDY_THEMES[value].scene, font: STUDY_THEMES[value].font }); }}>换个设计</button><button onClick={() => edit({ scene: STUDY_SCENES[(STUDY_SCENES.indexOf((active.scene || theme.scene) as StudyScene) + 1) % STUDY_SCENES.length] })}>换张插画</button>{active.format !== "epub" && <><label>字体 <select aria-label="写作字体" value={active.font || theme.font} onChange={e => edit({ font: e.target.value })}>{STUDY_FONTS.map(option => <option key={option.name} value={option.css}>{option.name}</option>)}</select></label><label>字号 <input type="number" min="14" max="40" value={fontSize} onChange={e => setFontSize(Math.max(14, Math.min(40, Number(e.target.value))))} /></label><button onClick={() => exportText(false)}>TXT</button><button onClick={() => exportText(true)}>Markdown</button></>}<button onClick={() => { if (active.deleted || confirm("移入回收站？可以恢复。")) edit({ deleted: !active.deleted }); }}>{active.deleted ? "恢复" : "移入回收站"}</button>{active.deleted && <button onClick={permanentlyDelete}>彻底删除</button>}</div>}
      {(active.kind === "manuscript" || active.kind === "chapter") && <aside className="study-tools"><button onClick={() => create("chapter", parentId)}>＋ 章节</button>{chapters.map(chapter => <button key={chapter.id} onClick={() => setActive(chapter)}>{chapter.title || "未命名章节"}</button>)}</aside>}
      {active.format === "epub" ? <EpubReader book={active} onChange={edit} /> : <article className={`study-page study-${theme.layout}`} style={{ background: theme.paper, color: theme.ink, fontFamily: active.font || theme.font, borderColor: theme.accent }}>
        <StudyArt scene={(active.scene || theme.scene) as StudyScene} /><small>{theme.mark}</small><input aria-label="作品标题" placeholder="无题" value={active.title} onChange={e => edit({ title: e.target.value })} />
        <textarea aria-label="正文" placeholder="从一句话开始。" value={active.text} style={{ fontSize, height: "auto" }} ref={node => { if (node) { node.style.height = "auto"; node.style.height = `${Math.max(400, node.scrollHeight)}px`; } }} onChange={e => edit({ text: e.target.value })} />
        <footer>{Array.from(active.text.replace(/\s/g, "")).length} 字 · {theme.name}</footer>
      </article>}
    </>}
  </section>;
}
