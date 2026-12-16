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
    node.style.height = "auto";
    node.style.height = `${Math.max(minHeight, node.scrollHeight)}px`;
  }, [minHeight, text]);

  return <div className="study-writing-area" style={{ fontSize }}>
    <textarea
      ref={resize}
      aria-label={label}
      placeholder={placeholder}
      value={text}
      onChange={event => onChange(event.target.value)}
      style={{ minHeight, caretColor: ink }}
    />
  </div>;
}
