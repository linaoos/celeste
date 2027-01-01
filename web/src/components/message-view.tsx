"use client";

import {
  Bookmark,
  Check,
  Copy,
  Download,
  Pencil,
  Play,
  RefreshCw,
  Share,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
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

function IconButton({
  label,
  pressed,
  testId,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  testId?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      data-testid={testId}
      onClick={onClick}
      className={`grid h-9 w-9 place-items-center rounded-full ${pressed ? "text-text" : "text-mute"} hover:bg-panel`}
    >
      {children}
    </button>
  );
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
  onFeedback,
  onPreview,
  onImage,
  onSources,
  accent = "#3aa0ff",
}: {
  lang: Lang;
  item: MessageRow;
  editing?: boolean;
  onEdit?: (item: MessageRow) => void;
  onSaveEdit?: (item: MessageRow, text: string) => void;
  onCancelEdit?: () => void;
  onRegenerate?: (item: MessageRow) => void;
  onSave?: (item: MessageRow) => void;
  onFeedback?: (item: MessageRow, value: "up" | "down") => void;
  onPreview?: (code: string) => void;
  onImage?: (src: string) => void;
  onSources?: (sources: ReturnType<typeof readSources>) => void;
  accent?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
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

  useEffect(() => {
    return () => {
      if (speaking) window.speechSynthesis?.cancel();
    };
  }, [speaking]);

  const reduce = useReducedMotion();
  const image = typeof item.payload?.image === "string" ? item.payload.image : typeof item.payload?.url === "string" && item.kind === "image" ? item.payload.url : "";
  const fileName = typeof item.payload?.name === "string" ? item.payload.name : "";
  const fileUrl = typeof item.payload?.url === "string" ? item.payload.url : "";
  const saved = item.payload?.saved === true;
  const feedback = item.payload?.feedback === "up" || item.payload?.feedback === "down" ? item.payload.feedback : null;
  const quote = typeof item.payload?.quote === "string" ? item.payload.quote : "";
  const display = stripCitationMarkers(item.content);
  const sources = readSources(item.payload?.sources);
  const shownSources = sources.length ? sources : extractSourcesFromText(item.content);

  if (!isVisibleMessage(item)) return null;

  async function copy(text = display) {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ text: display });
        return;
      } catch {
        // Fall back to copying when the share sheet is dismissed or unavailable.
      }
    }
    await copy();
  }

  function speak() {
    if (!window.speechSynthesis) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(display);
    utterance.lang = lang === "en" ? "en-US" : "ru-RU";
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    setSpeaking(true);
  }

  if (item.role === "user") {
    return (
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="group flex flex-col items-end gap-1"
        data-testid="user-message"
      >
        <div className="max-w-[80%] rounded-[20px] px-4 py-2.5" style={{ background: accent, color: inkOn(accent) }} data-testid="user-bubble">
          {quote && (
            <blockquote className="mb-2 border-l-2 border-current/30 pl-2 text-[13px] opacity-80" data-testid="message-quote">
              {quote}
            </blockquote>
          )}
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
        {!editing && (
          <div className="flex items-center opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
            <IconButton label={copied ? t(lang, "copied") : t(lang, "copy")} testId="copy-user-message" onClick={() => void copy(item.content)}>
              {copied ? <Check size={18} /> : <Copy size={18} />}
            </IconButton>
            {onEdit && (
              <IconButton
                label={t(lang, "edit")}
                testId="edit-message"
                onClick={() => {
                  setDraft(item.content);
                  onEdit(item);
                }}
              >
                <Pencil size={18} />
              </IconButton>
            )}
          </div>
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
      {item.kind !== "image" && display && (
        <div className="chat-md max-w-none rounded-[20px] bg-panel px-4 py-3 text-[17px] leading-7" data-quote-root={item.id}>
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
            {display}
          </ReactMarkdown>
        </div>
      )}
      {shownSources.length > 0 && onSources && (
        <SourcesPill lang={lang} sources={shownSources} onOpen={() => onSources(shownSources)} />
      )}
      <div className="flex flex-wrap items-center">
        <IconButton label={copied ? t(lang, "copied") : t(lang, "copy")} testId="copy-message" onClick={() => void copy()}>
          {copied ? <Check size={20} /> : <Copy size={20} />}
        </IconButton>
        <IconButton label={t(lang, "share")} testId="share-message" onClick={() => void share()}>
          <Share size={20} />
        </IconButton>
        {onFeedback && (
          <>
            <IconButton label={t(lang, "thumbsUp")} pressed={feedback === "up"} testId="thumbs-up" onClick={() => onFeedback(item, "up")}>
              <ThumbsUp size={20} fill={feedback === "up" ? "currentColor" : "none"} />
            </IconButton>
            <IconButton label={t(lang, "thumbsDown")} pressed={feedback === "down"} testId="thumbs-down" onClick={() => onFeedback(item, "down")}>
              <ThumbsDown size={20} fill={feedback === "down" ? "currentColor" : "none"} />
            </IconButton>
          </>
        )}
        <IconButton label={speaking ? t(lang, "stopReading") : t(lang, "readAloud")} pressed={speaking} testId="read-aloud" onClick={speak}>
          <Volume2 size={20} />
        </IconButton>
        {onRegenerate && (
          <IconButton label={t(lang, "regenerate")} testId="regenerate-message" onClick={() => onRegenerate(item)}>
            <RefreshCw size={20} />
          </IconButton>
        )}
        {onSave && (
          <IconButton label={saved ? t(lang, "savedMessage") : t(lang, "saveMessage")} pressed={saved} testId="save-message" onClick={() => onSave(item)}>
            <Bookmark size={20} fill={saved ? "currentColor" : "none"} />
          </IconButton>
        )}
        {artifact && onPreview && (
          <IconButton label={t(lang, "previewCode")} onClick={() => onPreview(artifact)}>
            <Play size={20} />
          </IconButton>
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
        aria-label={copied ? t(lang, "copied") : t(lang, "copy")}
        title={copied ? t(lang, "copied") : t(lang, "copy")}
        className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-white/10 text-mute"
        onClick={() => {
          const text = extractText(children);
          void navigator.clipboard.writeText(text);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? <Check size={16} /> : <Copy size={16} />}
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
