"use client";

import { Download, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { FileCard, LivePreview, fileFromFence, isRunnable } from "@/components/file-card";
import { SourcesPill } from "@/components/sources-pill";
import { t, type Lang } from "@/lib/i18n";
import { inkOn } from "@/lib/types";
import { extractSourcesFromText, readSources, stripCitationMarkers } from "@/lib/sources";
import type { MessageRow } from "@/lib/types";

export function isVisibleMessage(item: MessageRow) {
  if (item.role === "assistant" && !item.content.trim() && typeof item.payload?.image !== "string" && item.kind !== "question") {
    return false;
  }
  if ((item.role === "system" || item.role === "tool") && !item.content.trim()) return false;
  return true;
}

function imageList(item: MessageRow) {
  const many = Array.isArray(item.payload?.images) ? item.payload.images.filter((src): src is string => typeof src === "string" && src.length > 0) : [];
  if (many.length) return many;
  const image = typeof item.payload?.image === "string" ? item.payload.image : typeof item.payload?.url === "string" && item.kind === "image" ? item.payload.url : "";
  return image ? [image] : [];
}

function CopyChip({
  lang,
  open,
  onCopy,
}: {
  lang: Lang;
  open: boolean;
  onCopy: () => void;
}) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {open && (
        <motion.button
          type="button"
          data-testid="copy-message"
          initial={reduce ? false : { opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? undefined : { opacity: 0, y: -4 }}
          transition={{ duration: 0.16 }}
          className="rounded-full bg-white px-3 py-1.5 text-[13px] font-medium text-black"
          onClick={(event) => {
            event.stopPropagation();
            onCopy();
          }}
        >
          {t(lang, "copy")}
        </motion.button>
      )}
    </AnimatePresence>
  );
}

export function MessageView({
  lang,
  item,
  copyOpen = false,
  onCopyToggle,
  onImage,
  onSources,
  accent = "#3aa0ff",
}: {
  lang: Lang;
  item: MessageRow;
  copyOpen?: boolean;
  onCopyToggle?: () => void;
  onImage?: (src: string) => void;
  onSources?: (sources: ReturnType<typeof readSources>) => void;
  accent?: string;
}) {
  const reduce = useReducedMotion();
  const images = imageList(item);
  const files = Array.isArray(item.payload?.files)
    ? item.payload.files.filter((file): file is { name: string; url: string; mime?: string } => !!file && typeof file === "object" && typeof (file as { name?: unknown }).name === "string" && !(typeof (file as { mime?: unknown }).mime === "string" && (file as { mime: string }).mime.startsWith("image/")))
    : [];
  const quote = typeof item.payload?.quote === "string" ? item.payload.quote : "";
  const display = stripCitationMarkers(item.content);
  const sources = readSources(item.payload?.sources);
  const shownSources = sources.length ? sources : extractSourcesFromText(item.content);

  if (!isVisibleMessage(item)) return null;

  function toggleCopy() {
    if (window.getSelection()?.toString().trim()) return;
    onCopyToggle?.();
  }

  async function copyText() {
    await navigator.clipboard.writeText(item.role === "user" ? item.content : display);
  }

  if (item.role === "user") {
    return (
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        className="flex flex-col items-end gap-1"
        data-testid="user-message"
        data-copy-root=""
      >
        <div
          className="max-w-[80%] rounded-[20px] px-4 py-2.5 text-left"
          style={{ background: accent, color: inkOn(accent) }}
          data-testid="user-bubble"
          onClick={toggleCopy}
        >
          {quote && (
            <blockquote className="mb-2 border-l-2 border-current/30 pl-2 text-[13px] opacity-80" data-testid="message-quote">
              {quote}
            </blockquote>
          )}
          {images.length > 0 && (
            <span className={`mb-2 grid gap-1.5 ${images.length > 1 ? "grid-cols-2" : "grid-cols-1"}`} data-testid="user-images">
              {images.map((src) => (
                <span
                  key={src}
                  role="button"
                  tabIndex={0}
                  className="block overflow-hidden rounded-xl"
                  onClick={(event) => {
                    event.stopPropagation();
                    onImage?.(src);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") onImage?.(src);
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="max-h-40 w-full object-cover" />
                </span>
              ))}
            </span>
          )}
          {files.map((file) => (
            <a key={file.url || file.name} href={file.url || undefined} className="mb-1 block text-[13px] opacity-80" download={file.name} onClick={(event) => event.stopPropagation()}>
              {file.name}
            </a>
          ))}
          {item.content && <span className="block whitespace-pre-wrap">{item.content}</span>}
        </div>
        <CopyChip lang={lang} open={copyOpen} onCopy={() => void copyText()} />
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

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="max-w-[92%] space-y-2"
      data-testid="assistant-message"
      data-copy-root=""
    >
      {images.length > 0 && (
        <button type="button" onClick={() => onImage?.(images[0])} className="block overflow-hidden rounded-2xl" data-testid="generated-image">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={images[0]} alt="" className="max-h-72 w-full object-cover" />
        </button>
      )}
      {item.kind !== "image" && display && (
        <div
          className="chat-md max-w-none rounded-[20px] bg-panel px-4 py-3 text-[17px] leading-7"
          data-quote-root={item.id}
          onClick={toggleCopy}
        >
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeHighlight]}
            components={{
              img: ({ src, alt }) =>
                typeof src === "string" ? (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onImage?.(src);
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={alt ?? ""} className="max-h-72 rounded-2xl" />
                  </button>
                ) : null,
              pre: ({ children }) => {
                const parsed = fenceCode(children);
                const file = fileFromFence(parsed.language, parsed.text, 0);
                return (
                  <div className="my-3 space-y-2" onClick={(event) => event.stopPropagation()}>
                    {isRunnable(file) && <LivePreview file={file} />}
                    <FileCard lang={lang} file={file} />
                  </div>
                );
              },
            }}
          >
            {display}
          </ReactMarkdown>
        </div>
      )}
      {shownSources.length > 0 && onSources && (
        <SourcesPill lang={lang} sources={shownSources} onOpen={() => onSources(shownSources)} />
      )}
      <CopyChip lang={lang} open={copyOpen} onCopy={() => void copyText()} />
    </motion.div>
  );
}

function fenceCode(node: React.ReactNode): { language: string; text: string } {
  const child = Array.isArray(node) ? node[0] : node;
  if (child && typeof child === "object" && "props" in child) {
    const props = (child as { props?: { className?: string; children?: React.ReactNode } }).props;
    const language = props?.className?.match(/language-([\w-]+)/)?.[1] ?? "";
    return { language, text: extractText(props?.children).replace(/\n$/, "") };
  }
  return { language: "", text: extractText(node) };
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

export function Lightbox({ src, name, onClose, downloadLabel, closeLabel = "Закрыть" }: { src: string; name?: string; onClose: () => void; downloadLabel: string; closeLabel?: string }) {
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
        <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-white/10" aria-label={closeLabel}>
          <X size={16} />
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
      <iframe title="artifact" sandbox="allow-scripts" className="min-h-0 flex-1 bg-white" srcDoc={code} />
    </aside>
  );
}
