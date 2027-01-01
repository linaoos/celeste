"use client";

import { useState } from "react";
import { Mascot } from "./mascot";
import { t, type Lang } from "@/lib/i18n";
import { mascotAccent, mascotIds, mascotLabel, type Bot, type MascotId } from "@/lib/types";

export function BotSheet({
  lang,
  title,
  initialName,
  initialMascot,
  initialAccent,
  onClose,
  onSave,
}: {
  lang: Lang;
  title: string;
  initialName: string;
  initialMascot: MascotId;
  onClose: () => void;
  initialAccent?: string;
  onSave: (next: { name: string; mascot: MascotId; accent: string }) => void;
}) {
  const [name, setName] = useState(initialName);
  const [mascot, setMascot] = useState<MascotId>(initialMascot);
  const [accent, setAccent] = useState(initialAccent || mascotAccent[initialMascot]);

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-3 pb-[max(12px,var(--safe-bottom))] sm:items-center">
      <button type="button" className="absolute inset-0" aria-label={t(lang, "close")} onClick={onClose} />
      <div className="relative w-full max-w-md rounded-[24px] bg-panel p-4 shadow-[var(--shadow-sheet)]">
        <h2 className="text-[18px] font-semibold">{title}</h2>
        <label className="mt-4 block text-[13px] text-mute">{t(lang, "botName")}</label>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="mt-2 h-12 w-full rounded-full bg-raised px-4 outline-none"
          maxLength={24}
        />
        <p className="mt-4 text-[13px] text-mute">{t(lang, "pickMascot")}</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {mascotIds.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setMascot(id);
                setAccent(mascotAccent[id]);
              }}
              className="flex flex-col items-center gap-1 rounded-[18px] px-2 py-2"
              style={{ background: mascot === id ? "rgba(255,255,255,0.08)" : "transparent" }}
            >
              <Mascot bot={{ mascot: id, name: id }} size={56} />
              <span className="text-[12px] text-mute">{mascotLabel[id]}</span>
            </button>
          ))}
        </div>
        <label className="mt-4 flex items-center justify-between text-[13px] text-mute">
          {t(lang, "accentColor")}
          <input type="color" value={accent} onChange={(event) => setAccent(event.target.value)} className="h-9 w-12 cursor-pointer rounded bg-transparent" data-testid="accent-color" />
        </label>
        <button
          type="button"
          className="mt-4 h-12 w-full rounded-full bg-white text-[16px] font-medium text-black"
          onClick={() => {
            const trimmed = name.trim();
            if (!trimmed) return;
            onSave({ name: trimmed.slice(0, 24), mascot, accent });
          }}
        >
          {t(lang, "saveBot")}
        </button>
      </div>
    </div>
  );
}

export function botWithMascot(bot: Bot, mascot: MascotId): Bot {
  return { ...bot, mascot, accent: bot.mascot === mascot ? bot.accent : mascotAccent[mascot] };
}
