"use client";

import { AudioLines, Camera, File, Image as ImageIcon, Mic, Plus, Square } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRef, useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function Composer({
  lang,
  placeholder,
  accent,
  disabled,
  busy,
  pendingFile,
  onSend,
  onAttach,
  onMic,
  onVoice,
  onStop,
}: {
  lang: Lang;
  placeholder: string;
  accent: string;
  disabled?: boolean;
  busy?: boolean;
  pendingFile?: File | null;
  onSend: (text: string, file?: File) => void;
  onAttach: (file: File) => void;
  onMic: () => void;
  onVoice: () => void;
  onStop?: () => void;
}) {
  const [text, setText] = useState("");
  const [sheet, setSheet] = useState(false);
  const reduce = useReducedMotion();
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const mediaRef = useRef<HTMLInputElement>(null);

  function submit() {
    const value = text.trim();
    if (!value || disabled) return;
    onSend(value, pendingFile ?? undefined);
    setText("");
  }

  return (
    <div className="relative mx-auto w-full max-w-3xl px-3 pb-[max(12px,var(--safe-bottom))] pt-2">
      {pendingFile && (
        <div className="mb-2 rounded-2xl bg-panel px-3 py-2 text-[13px] text-mute">{pendingFile.name}</div>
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
          onClick={() => setSheet((v) => !v)}
          className="grid h-10 w-10 place-items-center rounded-full text-white"
          aria-label={t(lang, "attach")}
        >
          <Plus size={22} />
        </button>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-mute"
        />
        <button type="button" onClick={onMic} className="grid h-10 w-10 place-items-center text-white" aria-label="mic">
          <Mic size={20} />
        </button>
        <button
          type="button"
          onClick={busy ? onStop : text.trim() ? submit : onVoice}
          className="grid h-10 w-10 place-items-center rounded-full text-black"
          style={{ background: accent }}
          aria-label={busy ? t(lang, "stop") : text.trim() ? t(lang, "send") : "voice"}
        >
          {busy ? <Square size={14} fill="currentColor" /> : text.trim() ? "↑" : <AudioLines size={18} />}
        </button>
      </div>
      <input
        ref={mediaRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onAttach(file);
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
          const file = e.target.files?.[0];
          if (file) onAttach(file);
          setSheet(false);
        }}
      />
      <input
        ref={fileRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onAttach(file);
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
