"use client";

import { useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import { describeSchedule, type RoutineDraft } from "@/lib/routines";

export function RoutineCard({
  lang,
  draft,
  onSave,
  onDismiss,
}: {
  lang: Lang;
  draft: RoutineDraft;
  onSave: (draft: RoutineDraft) => void;
  onDismiss: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(draft);

  return (
    <article className="rounded-[22px] bg-panel p-4" data-testid="routine-card">
      <p className="text-[13px] text-mute">{t(lang, "routineProposal")}</p>
      {editing ? (
        <div className="mt-3 space-y-2">
          <input
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            className="w-full rounded-xl bg-raised px-3 py-2 outline-none"
            aria-label={t(lang, "routineName")}
          />
          <textarea
            value={form.instruction}
            onChange={(event) => setForm({ ...form, instruction: event.target.value })}
            className="min-h-20 w-full rounded-xl bg-raised px-3 py-2 outline-none"
            aria-label={t(lang, "routineInstruction")}
          />
          <input
            value={form.schedule}
            onChange={(event) => setForm({ ...form, schedule: event.target.value, scheduleLabel: event.target.value })}
            className="w-full rounded-xl bg-raised px-3 py-2 outline-none"
            aria-label={t(lang, "routineSchedule")}
          />
        </div>
      ) : (
        <div className="mt-2 space-y-1">
          <h2 className="text-[18px] font-semibold">{form.name}</h2>
          <p className="whitespace-pre-wrap text-[15px] text-mute">{form.instruction}</p>
          <p className="text-[14px]">{form.scheduleLabel || describeSchedule(form.schedule, lang)}</p>
          <p className="text-[13px] text-mute">{form.timezone}</p>
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onDismiss} className="rounded-full px-3 py-2 text-[14px] text-mute">
          {t(lang, "cancel")}
        </button>
        <button type="button" onClick={() => setEditing((value) => !value)} className="rounded-full bg-raised px-3 py-2 text-[14px]">
          {t(lang, "edit")}
        </button>
        <button
          type="button"
          data-testid="save-routine"
          onClick={() => onSave(form)}
          className="rounded-full bg-white px-4 py-2 text-[14px] font-medium text-black"
        >
          {t(lang, "save")}
        </button>
      </div>
    </article>
  );
}
