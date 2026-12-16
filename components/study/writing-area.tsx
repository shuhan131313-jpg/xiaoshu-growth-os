"use client";

import { useEffect, useRef, useState } from "react";

export type WritingMode = "focus" | "revise";

type Props = {
  documentId: string;
  label: string;
  text: string;
  fontSize: number;
  ink: string;
  minHeight: number;
  mode: WritingMode;
  placeholder?: string;
  onChange: (text: string) => void;
};

/** 光标所在句保持清晰；按中文句末标点和换行划分。 */
export function sentenceRange(text: string, position: number): [number, number] {
  const cursor = Math.max(0, Math.min(position, text.length));
  const boundary = /[。！？!?；;\n]/;
  let start = cursor;
  while (start > 0 && !boundary.test(text[start - 1])) start--;
  let end = cursor;
  while (end < text.length && !boundary.test(text[end])) end++;
  if (end < text.length) end++;
  return [start, end];
}

export function WritingArea({ documentId, label, text, fontSize, ink, minHeight, mode, placeholder, onChange }: Props) {
  const editor = useRef<HTMLTextAreaElement | null>(null);
  const [cursor, setCursor] = useState(0);
  const [composing, setComposing] = useState(false);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    setCursor(0);
    setComposing(false);
    setFocused(false);
  }, [documentId]);

  const range = sentenceRange(text, cursor);
  const showOverlay = mode === "focus" && !composing && focused && text.length > 0;
  const syncCursor = () => setCursor(editor.current?.selectionStart ?? 0);
  const resize = (node: HTMLTextAreaElement | null) => {
    editor.current = node;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.max(minHeight, node.scrollHeight)}px`;
  };

  return <div className={`study-writing-area${showOverlay ? " study-writing-area-focus" : ""}`} style={{ fontSize }}>
    {showOverlay && <div className="study-writing-overlay" aria-hidden="true">
      <span className="study-writing-faded">{text.slice(0, range[0])}</span>
      <span>{text.slice(range[0], range[1])}</span>
      <span className="study-writing-faded">{text.slice(range[1])}</span>
    </div>}
    <textarea
      ref={resize}
      aria-label={label}
      aria-description={mode === "focus" ? "追光模式：光标所在句清晰显示，切换精修可查看全文" : undefined}
      placeholder={placeholder}
      value={text}
      onChange={event => { onChange(event.target.value); setCursor(event.target.selectionStart); }}
      onFocus={() => { setFocused(true); syncCursor(); }}
      onBlur={() => setFocused(false)}
      onClick={syncCursor}
      onKeyUp={syncCursor}
      onSelect={syncCursor}
      onCompositionStart={() => setComposing(true)}
      onCompositionEnd={() => { setComposing(false); syncCursor(); }}
      style={{ minHeight, caretColor: ink }}
    />
  </div>;
}
