"use client";

import { useCallback } from "react";

type Props = {
  label: string;
  text: string;
  fontSize: number;
  ink: string;
  minHeight: number;
  placeholder?: string;
  onChange: (text: string) => void;
};

export function WritingArea({ label, text, fontSize, ink, minHeight, placeholder, onChange }: Props) {
  const resize = useCallback((node: HTMLTextAreaElement | null) => {
    if (!node) return;
    // 输入时不要先把长文本框缩回一行；那会让页面滚动位置跳到顶部。
    node.style.height = `${Math.max(minHeight, node.scrollHeight)}px`;
  }, [minHeight]);

  return <div className="study-writing-area" style={{ fontSize }}>
    <textarea
      ref={resize}
      aria-label={label}
      placeholder={placeholder}
      value={text}
      onChange={event => { resize(event.currentTarget); onChange(event.target.value); }}
      style={{ minHeight, caretColor: ink }}
    />
  </div>;
}
