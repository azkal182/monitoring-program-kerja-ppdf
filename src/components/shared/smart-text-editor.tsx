"use client";

import { useRef } from "react";
import { Bold, List, ListOrdered } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

interface SmartTextEditorProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

export function SmartTextEditor({
  id,
  value,
  onChange,
  placeholder,
  rows = 5,
  required,
  disabled,
  className,
}: SmartTextEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function updateWithCursor(nextValue: string, cursorPos: number) {
    onChange(nextValue);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(cursorPos, cursorPos);
    });
  }

  function insertPrefixOnCurrentLines(mode: "bullet" | "number") {
    const el = textareaRef.current;
    if (!el || disabled) return;

    const start = el.selectionStart;
    const end = el.selectionEnd;

    // Expand selection to full lines
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const nextNewline = value.indexOf("\n", end);
    const lineEnd = nextNewline === -1 ? value.length : nextNewline;

    const selectedBlock = value.slice(lineStart, lineEnd);
    const lines = selectedBlock.split("\n");

    const transformed = lines
      .map((line, idx) => {
        const cleaned = line.replace(/^(\s*)(?:[-*•]|\d+\.)\s+/, "$1");
        if (mode === "bullet") {
          return `- ${cleaned}`;
        }
        return `${idx + 1}. ${cleaned}`;
      })
      .join("\n");

    const nextValue =
      value.slice(0, lineStart) + transformed + value.slice(lineEnd);
    updateWithCursor(nextValue, lineStart + transformed.length);
  }

  function wrapBold() {
    const el = textareaRef.current;
    if (!el || disabled) return;

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end) || "teks tebal";
    const wrapped = `**${selected}**`;
    const nextValue = value.slice(0, start) + wrapped + value.slice(end);
    updateWithCursor(nextValue, start + wrapped.length);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.shiftKey || disabled) return;

    const el = textareaRef.current;
    if (!el) return;

    const pos = el.selectionStart;
    if (pos !== el.selectionEnd) return;

    const lineStart = value.lastIndexOf("\n", pos - 1) + 1;
    const currentLine = value.slice(lineStart, pos);

    // Bullet auto-continue
    const bulletMatch = currentLine.match(/^(\s*[-*•]\s+)(.*)$/);
    if (bulletMatch) {
      e.preventDefault();
      const [, prefix, content] = bulletMatch;
      if (content.trim() === "") {
        // Empty bullet line -> exit bullet list
        const nextValue = value.slice(0, lineStart) + value.slice(pos);
        updateWithCursor(nextValue, lineStart);
      } else {
        const insert = `\n${prefix}`;
        const nextValue = value.slice(0, pos) + insert + value.slice(pos);
        updateWithCursor(nextValue, pos + insert.length);
      }
      return;
    }

    // Numbered list auto-continue
    const numMatch = currentLine.match(/^(\s*)(\d+)\.\s+(.*)$/);
    if (numMatch) {
      e.preventDefault();
      const [, indent, numStr, content] = numMatch;
      if (content.trim() === "") {
        // Empty numbered line -> exit numbered list
        const nextValue = value.slice(0, lineStart) + value.slice(pos);
        updateWithCursor(nextValue, lineStart);
      } else {
        const nextNum = Number(numStr) + 1;
        const insert = `\n${indent}${nextNum}. `;
        const nextValue = value.slice(0, pos) + insert + value.slice(pos);
        updateWithCursor(nextValue, pos + insert.length);
      }
    }
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-md border bg-background focus-within:ring-2 focus-within:ring-ring/40",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-2 py-1.5">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={disabled}
            onClick={() => insertPrefixOnCurrentLines("bullet")}
            title="Daftar Poin (Bullet)"
          >
            <List className="mr-1 h-3.5 w-3.5" />
            Poin
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={disabled}
            onClick={() => insertPrefixOnCurrentLines("number")}
            title="Daftar Bernomor (Numbering)"
          >
            <ListOrdered className="mr-1 h-3.5 w-3.5" />
            Nomor
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={disabled}
            onClick={wrapBold}
            title="Tebalkan Teks (**teks**)"
          >
            <Bold className="mr-1 h-3.5 w-3.5" />
            Tebal
          </Button>
        </div>
        <span className="hidden text-[11px] text-muted-foreground sm:inline">
          Tekan Enter untuk lanjut poin/nomor otomatis
        </span>
      </div>

      <Textarea
        ref={textareaRef}
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        rows={rows}
        required={required}
        disabled={disabled}
        className="resize-y border-0 shadow-none focus-visible:ring-0"
      />
    </div>
  );
}
