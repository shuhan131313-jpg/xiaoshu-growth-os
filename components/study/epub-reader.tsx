"use client";

import { useEffect, useRef, useState } from "react";
import type { StudyDocument } from "@/lib/study/store";
import { base64ToBuffer } from "@/lib/study/store";
import { StudyArt, type StudyScene } from "./study-art";
import { STUDY_FONTS, STUDY_THEMES } from "@/lib/study/themes";

type ReaderTheme = NonNullable<StudyDocument["readerTheme"]>;
const readerThemes: { id: ReaderTheme; name: string; bg: string; ink: string }[] = [
  { id: "paper", name: "纸页", bg: "#fffdf5", ink: "#342f29" },
  { id: "night", name: "夜读", bg: "#182632", ink: "#e7e2d4" },
  { id: "green", name: "苔绿", bg: "#e5eee5", ink: "#293f34" },
];

export function EpubReader({ book, onChange }: { book: StudyDocument; onChange: (patch: Partial<StudyDocument>) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const rendition = useRef<any>(null);
  const latest = useRef(onChange);
  latest.current = onChange;
  const [chapters, setChapters] = useState<{ href: string; label: string }[]>([]);
  const [fontSize, setFontSize] = useState(book.readerSize || 100);
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>(book.readerTheme || "paper");
  const [font, setFont] = useState(book.font || STUDY_FONTS[0].css);
  const [error, setError] = useState("");

  useEffect(() => {
    let disposed = false;
    let source: any;
    (async () => {
      try {
        const ePub = (await import("epubjs")).default;
        if (!book.fileBase64 || !host.current) throw new Error("缺少电子书文件");
        source = ePub(base64ToBuffer(book.fileBase64), { replacements: "blob" });
        await source.ready;
        if (disposed || !host.current) return;
        const view = source.renderTo(host.current, { width: "100%", height: 620, flow: "paginated", manager: "default", allowScriptedContent: false });
        rendition.current = view;
        for (const theme of readerThemes) view.themes.register(theme.id, { body: { background: `${theme.bg} !important`, color: `${theme.ink} !important`, "line-height": "1.85 !important" } });
        view.themes.select(readerTheme);
        view.themes.font(font);
        view.themes.fontSize(`${fontSize}%`);
        view.on("relocated", (location: any) => { if (!disposed && location?.start?.cfi) latest.current({ location: location.start.cfi }); });
        const navigation = await source.loaded.navigation;
        if (!disposed) setChapters((navigation.toc || []).map((item: any) => ({ href: item.href, label: item.label })));
        await view.display(book.location || undefined);
      } catch (cause) { if (!disposed) setError(`电子书无法打开：${cause instanceof Error ? cause.message : "文件可能损坏或已加密"}`); }
    })();
    return () => { disposed = true; rendition.current?.destroy(); rendition.current = null; source?.destroy(); };
    // Metadata changes must not reset the EPUB rendition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id]);
  useEffect(() => { rendition.current?.themes.fontSize(`${fontSize}%`); }, [fontSize]);
  useEffect(() => { rendition.current?.themes.select(readerTheme); }, [readerTheme]);
  useEffect(() => { rendition.current?.themes.font(font); }, [font]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      if (event.key === "ArrowRight") rendition.current?.next();
      if (event.key === "ArrowLeft") rendition.current?.prev();
    };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, []);
  const current = readerThemes.find(theme => theme.id === readerTheme)!;
  const art = STUDY_THEMES[book.theme]?.scene || "lighthouse";
  return <div className="study-reader" style={{ background: current.bg, color: current.ink }}>
    <div className="study-reader-heading"><StudyArt scene={(book.scene || art) as StudyScene} /><div><small>THE READING ROOM</small><h2>{book.title}</h2></div></div>
    <div className="study-reader-controls">
      <button onClick={() => rendition.current?.prev()} aria-label="上一页">← 上一页</button>
      <button onClick={() => rendition.current?.next()} aria-label="下一页">下一页 →</button>
      <select aria-label="章节目录" defaultValue="" onChange={event => rendition.current?.display(event.target.value)}><option value="">章节目录</option>{chapters.map(chapter => <option key={chapter.href} value={chapter.href}>{chapter.label}</option>)}</select>
      <label>字号 <input type="range" min="75" max="175" value={fontSize} onChange={event => { const value = Number(event.target.value); setFontSize(value); latest.current({ readerSize: value }); }} /></label>
      <select aria-label="阅读主题" value={readerTheme} onChange={event => { const value = event.target.value as ReaderTheme; setReaderTheme(value); latest.current({ readerTheme: value }); }}>{readerThemes.map(theme => <option key={theme.id} value={theme.id}>{theme.name}</option>)}</select>
      <select aria-label="阅读字体" value={font} onChange={event => { setFont(event.target.value); latest.current({ font: event.target.value }); }}>{STUDY_FONTS.map(option => <option key={option.name} value={option.css}>{option.name}</option>)}</select>
    </div>
    {error && <p role="alert">{error}</p>}
    <div ref={host} className="study-reader-pages" style={{ background: current.bg }} />
  </div>;
}
