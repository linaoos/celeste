"use client";

import { Bookmark, Copy, Download, Pencil, RefreshCw, Play } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { t, type Lang } from "@/lib/i18n";
import type { MessageRow } from "@/lib/types";

export function isVisibleMessage(item: MessageRow) {
  if (item.role === "assistant" && !item.content.trim() && typeof item.payload?.image !== "string" && item.kind !== "question") {
    return false;
  }
  if ((item.role === "system" || item.role === "tool") && !item.content.trim()) return false;
  return true;
}

export function MessageView({
  lang,
  item,
  editing,
  onEdit,
  onSaveEdit,
  onCancelEdit,
  onRegenerate,
  onSave,
  onPreview,
  onImage,
}: {
  lang: Lang;
  item: MessageRow;
  editing?: boolean;
  onEdit?: (item: MessageRow) => void;
  onSaveEdit?: (item: MessageRow, text: string) => void;
  onCancelEdit?: () => void;
  onRegenerate?: (item: MessageRow) => void;
  onSave?: (item: MessageRow) => void;
  onPreview?: (code: string) => void;
  onImage?: (src: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [draft, setDraft] = useState(item.content);
  const editRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const node = editRef.current;
    if (!node || !editing) return;
    node.style.height = "auto";
    const line = Number.parseFloat(getComputedStyle(node).lineHeight) || 22;
    const cap = Math.max(line * 4, Math.floor((window.innerHeight * 0.5) / line) * line);
    const next = Math.min(node.scrollHeight, cap);
    node.style.height = `${Math.max(line * 3, next)}px`;
    node.style.overflowY = node.scrollHeight > cap + 1 ? "auto" : "hidden";
  }, [draft, editing]);

  useEffect(() => {
    if (!editing) return;
    editRef.current?.closest("form")?.scrollIntoView({ block: "nearest" });
  }, [editing]);
  const reduce = useReducedMotion();
  const image = typeof item.payload?.image === "string" ? item.payload.image : typeof item.payload?.url === "string" && item.kind === "image" ? item.payload.url : "";
  const fileName = typeof item.payload?.name === "string" ? item.payload.name : "";
  const fileUrl = typeof item.payload?.url === "string" ? item.payload.url : "";
  const saved = item.payload?.saved === true;

  if (!isVisibleMessage(item)) return null;

  async function copy() {
    await navigator.clipboard.writeText(item.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  if (item.role === "user") {
    return (
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col items-end gap-1"
      >
        <div className="max-w-[80%] rounded-[20px] bg-raised px-4 py-2.5">
          {image && (
            <button type="button" onClick={() => onImage?.(image)} className="mb-2 block overflow-hidden rounded-xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt="" className="max-h-56 w-full object-cover" />
            </button>
          )}
          {fileName && !image && (
            <a href={fileUrl || undefined} className="mb-1 block text-[13px] text-mute" download={fileName}>
              {fileName}
            </a>
          )}
          {editing ? (
            <form
              className="flex w-[min(72vw,28rem)] max-w-full flex-col"
              onSubmit={(event) => {
                event.preventDefault();
                const next = draft.trim();
                if (next) onSaveEdit?.(item, next);
              }}
            >
              <textarea
                ref={editRef}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                className="block max-h-[50vh] min-h-20 w-full resize-none bg-transparent leading-6 outline-none"
                data-testid="edit-input"
              />
              <div className="mt-3 flex shrink-0 justify-end gap-4 border-t border-white/10 pt-2 text-[13px]">
                <button type="button" onClick={onCancelEdit}>{t(lang, "cancel")}</button>
                <button type="submit">{t(lang, "save")}</button>
              </div>
            </form>
          ) : (
            <div>{item.content}</div>
          )}
        </div>
        {onEdit && !editing && (
          <button
            type="button"
            data-testid="edit-message"
            onClick={() => {
              setDraft(item.content);
              onEdit(item);
            }}
            className="flex items-center gap-1 text-[12px] text-mute"
          >
            <Pencil size={12} /> {t(lang, "edit")}
          </button>
        )}
      </motion.div>
    );
  }

  if (item.role === "system" || item.role === "tool") {
    return (
      <div className="flex items-center justify-center gap-2 text-[13px] text-mute">
        <span>{item.content}</span>
      </div>
    );
  }

  const artifact = extractArtifact(item.content);

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-[92%] space-y-2"
      data-testid="assistant-message"
    >
      {image && (
        <button type="button" onClick={() => onImage?.(image)} className="block overflow-hidden rounded-2xl" data-testid="generated-image">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="" className="max-h-72 w-full object-cover" />
        </button>
      )}
      {item.kind !== "image" && item.content.trim() && (
        <div className="chat-md max-w-none text-[17px] leading-7">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeHighlight]}
            components={{
              img: ({ src, alt }) =>
                typeof src === "string" ? (
                  <button type="button" onClick={() => onImage?.(src)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={alt ?? ""} className="max-h-72 rounded-2xl" />
                  </button>
                ) : null,
              pre: ({ children }) => <CodeBlock lang={lang}>{children}</CodeBlock>,
            }}
          >
            {item.content}
          </ReactMarkdown>
        </div>
      )}
      <div className="flex flex-wrap gap-3 text-[12px] text-mute">
        <button type="button" onClick={() => void copy()} className="flex items-center gap-1">
          <Copy size={12} /> {copied ? t(lang, "copied") : t(lang, "copy")}
        </button>
        {onRegenerate && (
          <button type="button" data-testid="regenerate-message" onClick={() => onRegenerate(item)} className="flex items-center gap-1">
            <RefreshCw size={12} /> {t(lang, "regenerate")}
          </button>
        )}
        {onSave && (
          <button type="button" onClick={() => onSave(item)} className="flex items-center gap-1">
            <Bookmark size={12} /> {saved ? t(lang, "savedMessage") : t(lang, "saveMessage")}
          </button>
        )}
        {artifact && onPreview && (
          <button type="button" onClick={() => onPreview(artifact)} className="flex items-center gap-1">
            <Play size={12} /> {t(lang, "previewCode")}
          </button>
        )}
      </div>
    </motion.div>
  );
}

function CodeBlock({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative my-3 overflow-hidden rounded-2xl bg-[#111113]">
      <button
        type="button"
        className="absolute right-2 top-2 rounded-full bg-white/10 px-2 py-1 text-[11px]"
        onClick={() => {
          const text = extractText(children);
          void navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
      >
        {copied ? t(lang, "copied") : t(lang, "copy")}
      </button>
      <pre className="overflow-auto p-4 pt-10 text-[13px]">{children}</pre>
    </div>
  );
}

function extractText(node: React.ReactNode): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (node && typeof node === "object" && "props" in node) {
    return extractText((node as { props?: { children?: React.ReactNode } }).props?.children);
  }
  return "";
}

export function extractArtifact(content: string) {
  const match = content.match(/```(?:html|htm)\n([\s\S]*?)```/i);
  return match?.[1]?.trim() || "";
}

export function Lightbox({ src, name, onClose, downloadLabel }: { src: string; name?: string; onClose: () => void; downloadLabel: string }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/90 p-4">
      <div className="mb-3 flex justify-end gap-2">
        <a
          href={src}
          download={name || "ybot-image.jpg"}
          className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-[13px]"
          onClick={(event) => event.stopPropagation()}
        >
          <Download size={14} /> {downloadLabel}
        </a>
        <button type="button" onClick={onClose} className="rounded-full bg-white/10 px-3 py-2 text-[13px]">
          ×
        </button>
      </div>
      <button type="button" onClick={onClose} className="grid min-h-0 flex-1 place-items-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="max-h-full max-w-full rounded-xl" />
      </button>
    </div>
  );
}

export function ArtifactPanel({
  lang,
  code,
  onClose,
}: {
  lang: Lang;
  code: string;
  onClose: () => void;
}) {
  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-xl flex-col border-l border-white/10 bg-ink">
      <div className="flex items-center justify-between px-4 py-3">
        <span className="font-medium">{t(lang, "previewCode")}</span>
        <button type="button" onClick={onClose} className="text-mute">
          {t(lang, "closePreview")}
        </button>
      </div>
      <iframe
        title="artifact"
        sandbox="allow-scripts"
        className="min-h-0 flex-1 bg-white"
        srcDoc={code}
      />
    </aside>
  );
}
