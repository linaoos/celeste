"use client";

import { useState } from "react";
import { Mascot } from "./mascot";
import { t, type Lang } from "@/lib/i18n";
import { defaultInstruction, mascotAccent, mascotIds, mascotLabel, type Bot, type MascotId } from "@/lib/types";

const templates = [
  {
    id: "helper",
    label: "Помощник",
    role: "Повседневные дела",
    instruction: "Помогай с планами, письмами и короткими ответами. Уточняй только то, без чего нельзя продолжить. Пиши спокойно и конкретно.",
  },
  {
    id: "research",
    label: "Исследователь",
    role: "Поиск и разбор",
    instruction: "Ищи проверяемые источники, сравнивай их и отделяй факты от мнений. В конце давай короткий вывод и что осталось неясным.",
  },
  {
    id: "editor",
    label: "Редактор",
    role: "Тексты",
    instruction: "Редактируй тексты: сохраняй смысл, убирай воду, предлагай более точные формулировки. Сначала дай исправленный вариант, потом коротко объясни правки.",
  },
  {
    id: "study",
    label: "Наставник",
    role: "Учёба",
    instruction: "Объясняй тему по шагам, проверяй понимание коротким вопросом и подстраивай сложность под ответ. Не перескакивай через пробелы в базе.",
  },
];

export function BotSheet({
  lang,
  title,
  initialName,
  initialMascot,
  initialAccent,
  initialRole,
  initialInstruction,
  allowEmptyName = false,
  onClose,
  onSave,
  onMemory,
}: {
  lang: Lang;
  title: string;
  initialName: string;
  initialMascot: MascotId;
  onClose: () => void;
  initialAccent?: string;
  initialRole?: string;
  initialInstruction?: string;
  allowEmptyName?: boolean;
  onSave: (next: { name: string; mascot: MascotId; accent: string; role: string; instruction: string }) => void;
  onMemory?: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [mascot, setMascot] = useState<MascotId>(initialMascot);
  const [accent, setAccent] = useState(initialAccent || mascotAccent[initialMascot]);
  const [role, setRole] = useState(initialRole || "Помощник");
  const [instruction, setInstruction] = useState(initialInstruction || defaultInstruction(initialName || mascotLabel[initialMascot], initialRole || "Помощник"));

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-3 pb-[max(12px,var(--safe-bottom))] sm:items-center">
      <button type="button" className="absolute inset-0" aria-label={t(lang, "close")} onClick={onClose} />
      <div className="relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-[24px] bg-panel p-4 shadow-[var(--shadow-sheet)]">
        <h2 className="text-[18px] font-semibold">{title}</h2>
        <label className="mt-4 block text-[13px] text-mute">{t(lang, "botName")}</label>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={mascotLabel[mascot]}
          className="mt-2 h-12 w-full rounded-full bg-raised px-4 outline-none"
          maxLength={24}
          data-testid="bot-name-input"
        />
        <label className="mt-4 block text-[13px] text-mute">{t(lang, "botRole")}</label>
        <input
          value={role}
          onChange={(event) => setRole(event.target.value.slice(0, 40))}
          className="mt-2 h-12 w-full rounded-full bg-raised px-4 outline-none"
          maxLength={40}
          data-testid="bot-role-input"
        />
        <p className="mt-4 text-[13px] text-mute">{t(lang, "botTemplates")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {templates.map((item) => (
            <button
              key={item.id}
              type="button"
              className="rounded-full bg-raised px-3 py-1.5 text-[13px]"
              onClick={() => {
                setRole(item.role);
                setInstruction(item.instruction);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        <label className="mt-4 block text-[13px] text-mute">{t(lang, "botInstruction")}</label>
        <textarea
          value={instruction}
          onChange={(event) => setInstruction(event.target.value.slice(0, 8000))}
          className="mt-2 min-h-32 w-full rounded-[18px] bg-raised px-4 py-3 text-[15px] outline-none"
          data-testid="bot-instruction-input"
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
        {onMemory && (
          <button type="button" className="mt-4 h-12 w-full rounded-full bg-raised text-[16px]" onClick={onMemory} data-testid="open-memory">
            {t(lang, "memory")}
          </button>
        )}
        <button
          type="button"
          className="mt-3 h-12 w-full rounded-full bg-white text-[16px] font-medium text-black"
          data-testid="save-bot"
          onClick={() => {
            const trimmed = name.trim() || (allowEmptyName ? mascotLabel[mascot] : "");
            if (!trimmed) return;
            const nextRole = role.trim().slice(0, 40) || "Помощник";
            onSave({
              name: trimmed.slice(0, 24),
              mascot,
              accent,
              role: nextRole,
              instruction: instruction.trim().slice(0, 8000) || defaultInstruction(trimmed, nextRole),
            });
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
