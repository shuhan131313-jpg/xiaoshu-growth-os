"use client";

import { useEffect, useRef, useState } from "react";
import { deleteStudyDocuments, newStudyDocument, saveStudyDocument, studyDocuments, type StudyDocument, type StudyKind } from "@/lib/study/store";
import { nextTheme, STUDY_FONTS, STUDY_THEMES } from "@/lib/study/themes";
import { DEFAULT_STUDY_BACKGROUND, STUDY_BACKGROUNDS, studyBackground } from "@/lib/study/backgrounds";
import { WritingArea, type WritingMode } from "@/components/study/writing-area";
import { Trash2 } from "lucide-react";
import "lxgw-wenkai-webfont/lxgwwenkai-regular.css";
import "@fontsource/ma-shan-zheng/400.css";
import "@fontsource/zcool-kuaile/400.css";
import "@fontsource/vt323/400.css";
import "./study.css";
import "./shelf.css";

export default function StudyPage() {
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [active, setActive] = useState<StudyDocument | null>(null);
  const [status, setStatus] = useState("正在打开书房…");
  const [trash, setTrash] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [home, setHome] = useState(true);
  const [looseFragments, setLooseFragments] = useState(false);
  const [writingMode, setWritingMode] = useState<WritingMode>("revise");
  const [backgroundPickerOpen, setBackgroundPickerOpen] = useState(false);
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
  function create(kind: StudyKind = "fragment", parentId?: string) {
    const parent = documents.find(row => row.id === parentId);
    const document = newStudyDocument(kind, parent?.theme ?? nextTheme(documents.map(row => row.theme)), parentId);
    document.scene = parent?.scene || STUDY_THEMES[document.theme].scene;
    document.backgroundId = parent?.backgroundId || DEFAULT_STUDY_BACKGROUND;
    persist(document); setActive(document); setHome(false);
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
  const theme = STUDY_THEMES[active?.theme ?? 0] || STUDY_THEMES[0];
  const parentDocument = documents.find(row => row.id === active?.parentId);
  const paper = studyBackground(active?.backgroundId || parentDocument?.backgroundId);
  const pageStyle = { backgroundImage: `url(${paper.url})`, backgroundColor: "#f7f3e9", color: paper.ink, fontFamily: active?.font || theme.font };
  const fontSize = active?.writerSize ?? 20;
  const parentId = active?.kind === "chapter" ? active.parentId : active?.id;
  const chapters = documents.filter(row => row.parentId === parentId && !row.deleted).sort((a,b) => a.order-b.order);
  const shelfRows = (kind: StudyKind) => documents.filter(row => row.kind === kind && !row.deleted && !row.parentId).sort((a,b) => b.updatedAt-a.updatedAt);
  const looseRows = shelfRows("fragment");
  const shelfBook = (row: StudyDocument) => { const t = STUDY_THEMES[row.theme] || STUDY_THEMES[0]; const bg = studyBackground(row.backgroundId); const count = documents.filter(item => item.parentId === row.id && !item.deleted).length; return <button key={row.id} className="study-cover study-paper-cover" style={{ backgroundImage: `url(${bg.url})`, color: bg.ink, fontFamily: row.font || t.font }} onClick={() => { setActive(row); setHome(false); setTrash(false); setLooseFragments(false); }}><span className="study-cover-copy"><small>{row.kind === "fragmentBook" ? "随笔集" : "我的作品"}</small><strong>{row.title || "无题"}</strong><em>{count} {row.kind === "fragmentBook" ? "篇" : "章"}</em></span></button>; };
  const goBack = () => { const parent = documents.find(row => row.id === active?.parentId); if (parent && !trash) setActive(parent); else if (active?.kind === "fragment" && !active.parentId && looseFragments) setActive(null); else { setActive(null); setLooseFragments(false); setHome(true); } setImmersive(false); };
  const backLabel = active?.parentId ? (active.kind === "fragment" ? "返回随笔集" : "返回作品目录") : active?.kind === "fragment" && looseFragments ? "返回未归档随笔" : "返回书架";
  const isVolume = active?.kind === "manuscript" || active?.kind === "fragmentBook";
  return <section className={`study ${immersive ? "study-immersive" : ""}`}>
    {!immersive && <header className="study-header"><small>A ROOM OF ONE’S OWN</small><h1>书房 <i>THE STUDY</i></h1><p>留一盏灯，给尚未写下的句子。</p></header>}
    <div className="study-tools"><span role="status">{status}</span>{(active || trash || !home) && <button onClick={() => { if (trash) { setTrash(false); setActive(null); setHome(true); } else goBack(); }}>{backLabel}</button>}{active && <button onClick={() => setImmersive(!immersive)}>{immersive ? "退出沉浸" : "沉浸"}</button>}</div>
    {home && !active && !trash ? <div className="study-bookshelf">
      <div className="study-shelf"><div className="study-shelf-head"><h2>我的作品</h2><button className="study-shelf-action" onClick={() => create("manuscript")}>＋ 新建文章</button></div><div className="study-shelf-books">{shelfRows("manuscript").map(shelfBook)}{!shelfRows("manuscript").length && <p>给下一部作品留个位置。</p>}</div></div>
      <div className="study-shelf"><div className="study-shelf-head"><h2>随笔集</h2><button className="study-shelf-action" onClick={() => create("fragmentBook")}>＋ 新建随笔集</button></div><div className="study-shelf-books">{shelfRows("fragmentBook").map(shelfBook)}{looseRows.length > 0 && <button className="study-cover study-paper-cover" style={{ backgroundImage: `url(${studyBackground().url})` }} onClick={() => { setLooseFragments(true); setHome(false); }}><span className="study-cover-copy"><small>旧随笔</small><strong>未归档随笔</strong><em>{looseRows.length} 篇</em></span></button>}{!shelfRows("fragmentBook").length && !looseRows.length && <p>把零散的句子收进一本书里。</p>}</div></div>
      <button className="study-trash-corner" aria-label="打开回收站" title="回收站" onClick={() => { setTrash(true); setHome(false); }}><Trash2 size={19} /><span>回收站</span></button>
    </div> : null}
    {looseFragments && !active && !trash && !home && <section className="study-loose"><h2>未归档随笔</h2><div className="study-volume-list">{looseRows.map((row, index) => <button key={row.id} className="study-volume-item" onClick={() => setActive(row)}><span>{String(index + 1).padStart(2, "0")}</span><strong>{row.title || "无题随笔"}</strong><small>{Array.from(row.text.replace(/\s/g, "")).length} 字</small></button>)}</div></section>}
    {trash && !active ? <><h2>回收站</h2><div className="study-wall">{documents.filter(row => row.deleted).map(row => { const bg = studyBackground(row.backgroundId); return <button key={row.id} className="study-card study-paper-card" style={{ backgroundImage: `url(${bg.url})`, color: bg.ink }} onClick={() => setActive(row)}><h2>{row.title || "无题"}</h2></button>; })}</div></> : null}
    {active ? <>
      <div className="study-mode-switch" role="group" aria-label="写作模式">
        <button type="button" aria-pressed={writingMode === "focus"} onClick={() => setWritingMode("focus")}>追光</button>
        <button type="button" aria-pressed={writingMode === "revise"} onClick={() => setWritingMode("revise")}>精修</button>
      </div>
      {!immersive && <><div className="study-tools"><button onClick={() => setBackgroundPickerOpen(value => !value)} aria-expanded={backgroundPickerOpen}>换个背景</button><label>字体 <select aria-label="写作字体" value={active.font || theme.font} onChange={e => edit({ font: e.target.value })}>{STUDY_FONTS.map(option => <option key={option.name} value={option.css}>{option.name}</option>)}</select></label><label>字号 <input type="number" min="14" max="40" value={fontSize} onChange={e => edit({ writerSize: Math.max(14, Math.min(40, Number(e.target.value))) })} /></label><button onClick={() => exportText(false)}>TXT</button><button onClick={() => exportText(true)}>Markdown</button><button onClick={() => { if (active.deleted || confirm("移入回收站？可以恢复。")) edit({ deleted: !active.deleted }); }}>{active.deleted ? "恢复" : "移入回收站"}</button>{active.deleted && <button onClick={permanentlyDelete}>彻底删除</button>}</div>
      {backgroundPickerOpen && <div className="study-background-picker" role="group" aria-label="选择写作背景">{STUDY_BACKGROUNDS.map((option, index) => <button key={option.id} type="button" aria-label={`背景 ${index + 1}`} aria-pressed={paper.id === option.id} style={{ backgroundImage: `url(${option.url})` }} onClick={() => { edit({ backgroundId: option.id }); setBackgroundPickerOpen(false); }} />)}</div>}</>}
      {active.kind === "chapter" && <aside className="study-tools">{chapters.map(chapter => <button key={chapter.id} onClick={() => setActive(chapter)}>{chapter.title || "无题"}</button>)}</aside>}
      {isVolume ? <article className="study-page study-volume study-paper-page" style={pageStyle}>
        <small>{active.kind === "manuscript" ? "我的作品" : "随笔集"}</small><input aria-label={active.kind === "manuscript" ? "作品名称" : "随笔集名称"} placeholder={active.kind === "manuscript" ? "给这部作品起个名字" : "给这本随笔集起个名字"} value={active.title} onChange={e => edit({ title: e.target.value })} />
        <div className="study-volume-list"><button className="study-volume-new" onClick={() => create(active.kind === "fragmentBook" ? "fragment" : "chapter", active.id)}>＋ {active.kind === "fragmentBook" ? "新建随笔" : "新建章节"}</button>{chapters.map((chapter, index) => <button key={chapter.id} className="study-volume-item" onClick={() => setActive(chapter)}><span>{String(index + 1).padStart(2, "0")}</span><strong>{chapter.title || (active.kind === "fragmentBook" ? "无题随笔" : "未命名章节")}</strong><small>{Array.from(chapter.text.replace(/\s/g, "")).length} 字</small></button>)}{!chapters.length && <p>还没有{active.kind === "fragmentBook" ? "随笔" : "章节"}，从这里开始写。</p>}</div>
        {active.text && <WritingArea key={active.id} documentId={active.id} label="作品原有正文" text={active.text} fontSize={fontSize} ink={paper.ink} minHeight={160} mode={writingMode} onChange={text => edit({ text })} />}
      </article> : <article className="study-page study-paper-page" style={pageStyle}>
        <input aria-label="作品标题" placeholder="无题" value={active.title} onChange={e => edit({ title: e.target.value })} />
        <WritingArea key={active.id} documentId={active.id} label="正文" placeholder="从一句话开始。" text={active.text} fontSize={fontSize} ink={paper.ink} minHeight={400} mode={writingMode} onChange={text => edit({ text })} />
        <footer>{Array.from(active.text.replace(/\s/g, "")).length} 字</footer>
      </article>}
    </> : null}
  </section>;
}
