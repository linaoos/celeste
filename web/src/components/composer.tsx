"use client";

import { AudioLines, Camera, Expand, File, Image as ImageIcon, Mic, Plus, Square, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import { inkOn } from "@/lib/types";
import { cn } from "@/lib/utils";

export function Composer({
  lang,
  placeholder,
  accent,
  disabled,
  busy,
  listening,
  pendingFiles,
  quote,
  onClearQuote,
  onSend,
  onAttach,
  onRemoveFile,
  onPreviewFile,
  onMic,
  onVoice,
  onStop,
  onInteract,
}: {
  lang: Lang;
  placeholder: string;
  accent: string;
  disabled?: boolean;
  busy?: boolean;
  listening?: boolean;
  pendingFiles?: File[];
  quote?: string;
  onClearQuote?: () => void;
  onSend: (text: string, files?: File[]) => void;
  onAttach: (files: File[]) => void;
  onRemoveFile?: (index: number) => void;
  onPreviewFile?: (file: File) => void;
  onMic: () => void;
  onVoice: () => void;
  onStop?: () => void;
  onInteract?: () => void;
}) {
  const [text, setText] = useState("");
  const [sheet, setSheet] = useState(false);
  const reduce = useReducedMotion();
  const files = pendingFiles ?? [];
  const previews = useMemo(
    () => (pendingFiles ?? []).map((file) => (file.type.startsWith("image/") ? URL.createObjectURL(file) : "")),
    [pendingFiles],
  );
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const mediaRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      previews.forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    };
  }, [previews]);

  function submit() {
    const value = text.trim();
    if ((!value && files.length === 0) || disabled) return;
    onSend(value || files[0]?.name || "", files);
    setText("");
    onClearQuote?.();
  }

  function takeFiles(list: FileList | null) {
    const room = Math.max(0, 10 - files.length);
    const next = [...(list ?? [])].slice(0, room);
    if (next.length) onAttach(next);
  }

  return (
    <div className="relative mx-auto w-full max-w-3xl px-3 pb-[max(12px,var(--safe-bottom))] pt-2">
      {quote && (
        <div className="mb-2 flex items-center gap-2 rounded-2xl bg-panel px-3 py-2" data-testid="quote-chip">
          <span className="min-w-0 flex-1 truncate text-[13px] text-mute">{quote}</span>
          <button type="button" onClick={onClearQuote} className="grid h-8 w-8 place-items-center rounded-full text-mute" aria-label={t(lang, "close")}>
            <X size={16} />
          </button>
        </div>
      )}
      {files.length > 0 && (
        <div className="mb-2 flex gap-2 overflow-x-auto pb-1" data-testid="pending-file">
          {files.map((file, index) => (
            <div key={`${file.name}-${index}`} className="relative h-[72px] w-[72px] shrink-0">
              {previews[index] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previews[index]} alt="" className="h-[72px] w-[72px] rounded-2xl object-cover" />
              ) : (
                <span className="grid h-[72px] w-[72px] place-items-center rounded-2xl bg-panel text-mute" title={file.name}>
                  <File size={18} />
                </span>
              )}
              {previews[index] && (
                <button
                  type="button"
                  onClick={() => onPreviewFile?.(file)}
                  className="absolute bottom-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-black/70 text-white"
                  aria-label={t(lang, "expand")}
                >
                  <Expand size={12} />
                </button>
              )}
              <button
                type="button"
                onClick={() => onRemoveFile?.(index)}
                className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-black text-white"
                aria-label={t(lang, "close")}
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
      <AnimatePresence>
        {sheet && (
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: 8 }}
            className="absolute bottom-[76px] left-3 z-20 w-[240px] overflow-hidden rounded-2xl bg-[#2a2a2c] shadow-[var(--shadow-sheet)]"
          >
            <SheetRow color="#30d158" icon={<ImageIcon size={16} />} label={t(lang, "photoVideo")} onClick={() => mediaRef.current?.click()} />
            <SheetRow color="#8e8e93" icon={<Camera size={16} />} label={t(lang, "takePhoto")} onClick={() => cameraRef.current?.click()} />
            <SheetRow color="#0a84ff" icon={<File size={16} />} label={t(lang, "chooseFile")} onClick={() => fileRef.current?.click()} />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="flex items-center gap-2 rounded-full bg-panel px-2 py-1.5">
        <button
          type="button"
          onClick={() => {
            onInteract?.();
            setSheet((v) => !v);
          }}
          className="grid h-10 w-10 place-items-center rounded-full text-white"
          aria-label={t(lang, "attach")}
        >
          <Plus size={22} />
        </button>
        <input
          value={text}
          onFocus={() => onInteract?.()}
          onChange={(e) => {
            onInteract?.();
            setText(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-mute"
        />
        <button
          type="button"
          onClick={() => {
            onInteract?.();
            onMic();
          }}
          className={cn("grid h-10 w-10 place-items-center", listening ? "text-[#ff7a6e]" : "text-white")}
          aria-label={listening ? t(lang, "stopListening") : "mic"}
          aria-pressed={listening}
        >
          <Mic size={20} />
        </button>
        <button
          type="button"
          onClick={() => {
            onInteract?.();
            if (busy) onStop?.();
            else if (text.trim() || files.length) submit();
            else onVoice();
          }}
          className="grid h-10 w-10 place-items-center rounded-full"
          style={{ background: accent, color: inkOn(accent) }}
          aria-label={busy ? t(lang, "stop") : text.trim() || files.length ? t(lang, "send") : "voice"}
        >
          {busy ? <Square size={14} fill="currentColor" /> : text.trim() || files.length ? "↑" : <AudioLines size={18} />}
        </button>
      </div>
      <input
        ref={mediaRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          takeFiles(e.target.files);
          e.target.value = "";
          setSheet(false);
        }}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          takeFiles(e.target.files);
          e.target.value = "";
          setSheet(false);
        }}
      />
      <input
        ref={fileRef}
        type="file"
        accept=".txt,.md,.csv,.json,.pdf,.ts,.tsx,.js,.py,.css,.html,.xml,.yml,.yaml,.log,text/*,application/pdf,application/json,image/*"
        multiple
        className="hidden"
        data-testid="file-input"
        onChange={(e) => {
          takeFiles(e.target.files);
          e.target.value = "";
          setSheet(false);
        }}
      />
    </div>
  );
}

function SheetRow({
  color,
  icon,
  label,
  onClick,
}: {
  color: string;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className={cn("flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-white/5")}>
      <span className="grid h-8 w-8 place-items-center rounded-full text-white" style={{ background: color }}>
        {icon}
      </span>
      <span>{label}</span>
    </button>
  );
}
