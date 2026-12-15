"use client";

import { useEffect, useRef, useState } from "react";
import { deleteStudyDocuments, fileToBase64, newStudyDocument, saveStudyDocument, studyDocuments, type StudyDocument, type StudyKind } from "@/lib/study/store";
import { nextTheme, STUDY_FONTS, STUDY_THEMES } from "@/lib/study/themes";
import { EpubReader } from "@/components/study/epub-reader";
import { StudyArt, STUDY_SCENES, type StudyScene } from "@/components/study/study-art";
import { Trash2 } from "lucide-react";
import "lxgw-wenkai-webfont/lxgwwenkai-regular.css";
import "@fontsource/ma-shan-zheng/400.css";
import "@fontsource/zcool-kuaile/400.css";
import "@fontsource/vt323/400.css";
import "./study.css";
import "./reader.css";
import "./shelf.css";

export default function StudyPage() {
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [active, setActive] = useState<StudyDocument | null>(null);
  const [status, setStatus] = useState("正在打开书房…");
  const [trash, setTrash] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [fontSize, setFontSize] = useState(20);
  const [home, setHome] = useState(true);
  const bookFileInput = useRef<HTMLInputElement>(null);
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
  async function importText(file?: File) {
    if (!file) return;
    const epub = /\.epub$/i.test(file.name) || file.type === "application/epub+zip";
    const txt = /\.txt$/i.test(file.name) || file.type === "text/plain";
    if (!epub && !txt) { setStatus("请选择 EPUB 或 TXT 文件"); return; }
    setStatus("正在导入书籍…");
    try {
      const document = newStudyDocument("book", nextTheme(documents.map(row => row.theme)));
      document.title = file.name.replace(/\.(txt|epub)$/i, "") || "未命名书籍";
      document.format = epub ? "epub" : "txt";
      document.scene = STUDY_THEMES[document.theme].scene;
      if (epub) {
        const ePub = (await import("epubjs")).default;
        const bytes = await file.arrayBuffer();
        const source = ePub(bytes);
        try { await source.ready; await source.loaded.navigation; } finally { source.destroy(); }
        document.fileBase64 = await fileToBase64(file);
      } else document.text = await file.text();
      pending.current++;
      try {
        queue.current = queue.current.catch(() => {}).then(() => saveStudyDocument(document));
        await queue.current;
      } finally { pending.current--; }
      setDocuments(rows => [...rows, document]);
      setActive(document); setHome(false); setStatus("导入完成，书籍已保存");
    } catch (error) { setStatus(`导入失败：${error instanceof Error ? error.message : "文件无法读取或存储"}`); }
  }
  const theme = STUDY_THEMES[active?.theme ?? 0] || STUDY_THEMES[0];
  const parentId = active?.kind === "chapter" ? active.parentId : active?.id;
  const chapters = documents.filter(row => row.parentId === parentId && !row.deleted).sort((a,b) => a.order-b.order);
  const shelfRows = (kind: StudyKind) => documents.filter(row => row.kind === kind && !row.deleted && !row.parentId).sort((a,b) => b.updatedAt-a.updatedAt);
  const shelfBook = (row: StudyDocument) => { const t = STUDY_THEMES[row.theme] || STUDY_THEMES[0]; return <button key={row.id} className={`study-spine study-spine-${t.layout}`} style={{ background: t.paper, color: t.ink, borderColor: t.accent, fontFamily: row.font || t.font }} onClick={() => { setActive(row); setHome(false); setTrash(false); }}><span>{row.title || "无题"}</span><small>{row.kind === "book" ? row.format?.toUpperCase() || "TXT" : row.kind === "fragmentBook" ? `${documents.filter(item => item.parentId === row.id && !item.deleted).length} 篇` : row.kind === "fragment" ? "随笔" : `${documents.filter(item => item.parentId === row.id && !item.deleted).length} 章`}</small></button>; };
  const goBack = () => { const parent = documents.find(row => row.id === active?.parentId); if (parent && !trash) setActive(parent); else { setActive(null); setHome(true); } setImmersive(false); };
  const isVolume = active?.kind === "manuscript" || active?.kind === "fragmentBook";
  return <section className={`study ${immersive ? "study-immersive" : ""}`}>
    {!immersive && <header className="study-header"><small>A ROOM OF ONE’S OWN</small><h1>书房 <i>THE STUDY</i></h1><p>留一盏灯，给尚未写下的句子。</p></header>}
    <div className="study-tools"><span role="status">{status}</span>{(active || trash || !home) && <button onClick={() => { if (trash) { setTrash(false); setActive(null); setHome(true); } else goBack(); }}>返回书架</button>}{active && <button onClick={() => setImmersive(!immersive)}>{immersive ? "退出沉浸" : "沉浸"}</button>}</div>
    {home && !active && !trash ? <div className="study-bookshelf">
      <div className="study-shelf"><div className="study-shelf-head"><h2>正在看的书</h2><button type="button" className="study-shelf-action" onClick={() => bookFileInput.current?.click()}>＋ 导入书籍</button><input ref={bookFileInput} className="study-file-input" type="file" accept=".epub,.txt,application/epub+zip,text/plain" onChange={e => { void importText(e.target.files?.[0]); e.target.value = ""; }} /></div><div className="study-shelf-books">{shelfRows("book").map(shelfBook)}{!shelfRows("book").length && <p>这里会放你导入的书。</p>}</div></div>
      <div className="study-shelf"><div className="study-shelf-head"><h2>我的作品</h2><button className="study-shelf-action" onClick={() => create("manuscript")}>＋ 新建文章</button></div><div className="study-shelf-books">{shelfRows("manuscript").map(shelfBook)}{!shelfRows("manuscript").length && <p>给下一部作品留个位置。</p>}</div></div>
      <div className="study-shelf"><div className="study-shelf-head"><h2>随笔集</h2><button className="study-shelf-action" onClick={() => create("fragmentBook")}>＋ 新建随笔集</button></div><div className="study-shelf-books">{shelfRows("fragmentBook").map(shelfBook)}{shelfRows("fragment").map(shelfBook)}{!shelfRows("fragmentBook").length && !shelfRows("fragment").length && <p>把零散的句子收进一本书里。</p>}</div></div>
      <button className="study-trash-corner" aria-label="打开回收站" title="回收站" onClick={() => { setTrash(true); setHome(false); }}><Trash2 size={19} /><span>回收站</span></button>
    </div> : null}
    {trash && !active ? <><h2>回收站</h2><div className="study-wall">{documents.filter(row => row.deleted).map(row => { const t = STUDY_THEMES[row.theme] || STUDY_THEMES[0]; return <button key={row.id} className="study-card" style={{ background: t.paper, color: t.ink }} onClick={() => setActive(row)}><StudyArt scene={(row.scene || t.scene) as StudyScene} /><h2>{row.title || "无题"}</h2></button>; })}</div></> : null}
    {active ? <>
      {!immersive && <div className="study-tools"><button onClick={() => { const value = nextTheme(documents.map(row => row.theme), active.theme); edit({ theme: value, scene: STUDY_THEMES[value].scene, font: STUDY_THEMES[value].font }); }}>换个设计</button><button onClick={() => edit({ scene: STUDY_SCENES[(STUDY_SCENES.indexOf((active.scene || theme.scene) as StudyScene) + 1) % STUDY_SCENES.length] })}>换张插画</button>{active.format !== "epub" && <><label>字体 <select aria-label="写作字体" value={active.font || theme.font} onChange={e => edit({ font: e.target.value })}>{STUDY_FONTS.map(option => <option key={option.name} value={option.css}>{option.name}</option>)}</select></label><label>字号 <input type="number" min="14" max="40" value={fontSize} onChange={e => setFontSize(Math.max(14, Math.min(40, Number(e.target.value))))} /></label><button onClick={() => exportText(false)}>TXT</button><button onClick={() => exportText(true)}>Markdown</button></>}<button onClick={() => { if (active.deleted || confirm("移入回收站？可以恢复。")) edit({ deleted: !active.deleted }); }}>{active.deleted ? "恢复" : "移入回收站"}</button>{active.deleted && <button onClick={permanentlyDelete}>彻底删除</button>}</div>}
      {active.kind === "chapter" && <aside className="study-tools"><button onClick={() => setActive(documents.find(row => row.id === active.parentId) || null)}>返回作品目录</button>{chapters.map(chapter => <button key={chapter.id} onClick={() => setActive(chapter)}>{chapter.title || "无题"}</button>)}</aside>}
      {isVolume ? <article className={`study-page study-volume study-${theme.layout}`} style={{ background: theme.paper, color: theme.ink, fontFamily: active.font || theme.font, borderColor: theme.accent }}>
        <StudyArt scene={(active.scene || theme.scene) as StudyScene} /><small>{active.kind === "manuscript" ? "MANUSCRIPTS" : "FRAGMENTS"}</small><input aria-label={active.kind === "manuscript" ? "作品名称" : "随笔集名称"} placeholder={active.kind === "manuscript" ? "给这部作品起个名字" : "给这本随笔集起个名字"} value={active.title} onChange={e => edit({ title: e.target.value })} />
        <div className="study-volume-list"><button className="study-volume-new" onClick={() => create(active.kind === "fragmentBook" ? "fragment" : "chapter", active.id)}>＋ {active.kind === "fragmentBook" ? "新建随笔" : "新建章节"}</button>{chapters.map((chapter, index) => <button key={chapter.id} className="study-volume-item" onClick={() => setActive(chapter)}><span>{String(index + 1).padStart(2, "0")}</span><strong>{chapter.title || (active.kind === "fragmentBook" ? "无题随笔" : "未命名章节")}</strong><small>{Array.from(chapter.text.replace(/\s/g, "")).length} 字</small></button>)}{!chapters.length && <p>还没有{active.kind === "fragmentBook" ? "随笔" : "章节"}，从这里开始写。</p>}</div>
        {active.text && <textarea aria-label="作品原有正文" value={active.text} style={{ fontSize, height: "auto" }} ref={node => { if (node) { node.style.height = "auto"; node.style.height = `${Math.max(160, node.scrollHeight)}px`; } }} onChange={e => edit({ text: e.target.value })} />}
      </article> : active.format === "epub" ? <EpubReader book={active} onChange={edit} /> : <article className={`study-page study-${theme.layout}`} style={{ background: theme.paper, color: theme.ink, fontFamily: active.font || theme.font, borderColor: theme.accent }}>
        <StudyArt scene={(active.scene || theme.scene) as StudyScene} /><small>{theme.mark}</small><input aria-label="作品标题" placeholder="无题" value={active.title} onChange={e => edit({ title: e.target.value })} />
        <textarea aria-label="正文" placeholder="从一句话开始。" value={active.text} style={{ fontSize, height: "auto" }} ref={node => { if (node) { node.style.height = "auto"; node.style.height = `${Math.max(400, node.scrollHeight)}px`; } }} onChange={e => edit({ text: e.target.value })} />
        <footer>{Array.from(active.text.replace(/\s/g, "")).length} 字 · {theme.name}</footer>
      </article>}
    </> : null}
  </section>;
}
