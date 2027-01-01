"use client";

import { Copy, Pencil, RefreshCw, Play } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { t, type Lang } from "@/lib/i18n";
import type { MessageRow } from "@/lib/types";

export function MessageView({
  lang,
  item,
  onEdit,
  onRegenerate,
  onPreview,
  onImage,
}: {
  lang: Lang;
  item: MessageRow;
  onEdit?: (item: MessageRow) => void;
  onRegenerate?: (item: MessageRow) => void;
  onPreview?: (code: string) => void;
  onImage?: (src: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const reduce = useReducedMotion();
  const image = typeof item.payload?.image === "string" ? item.payload.image : "";
  const fileName = typeof item.payload?.name === "string" ? item.payload.name : "";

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
          {fileName && !image && <div className="mb-1 text-[13px] text-mute">{fileName}</div>}
          <div>{item.content}</div>
        </div>
        {onEdit && (
          <button type="button" data-testid="edit-message" onClick={() => onEdit(item)} className="flex items-center gap-1 text-[12px] text-mute">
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
        <button type="button" onClick={() => onImage?.(image)} className="block overflow-hidden rounded-2xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="" className="max-h-72 w-full object-cover" />
        </button>
      )}
      <div className="prose prose-invert max-w-none text-[17px] leading-7">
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
      <div className="flex flex-wrap gap-3 text-[12px] text-mute">
        <button type="button" onClick={() => void copy()} className="flex items-center gap-1">
          <Copy size={12} /> {copied ? t(lang, "copied") : t(lang, "copy")}
        </button>
        {onRegenerate && (
          <button type="button" data-testid="regenerate-message" onClick={() => onRegenerate(item)} className="flex items-center gap-1">
            <RefreshCw size={12} /> {t(lang, "regenerate")}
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

export function Lightbox({ src, onClose }: { src: string; onClose: () => void }) {
  return (
    <button type="button" onClick={onClose} className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="max-h-full max-w-full rounded-xl" />
    </button>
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
