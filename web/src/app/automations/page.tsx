"use client";

import Link from "next/link";
import { BackButton } from "@/components/back-button";
import { Pause, Play, Trash2 } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { t } from "@/lib/i18n";
import {
  cronFromPicker,
  deleteRoutine,
  describeSchedule,
  formatInZone,
  listRoutineRuns,
  listRoutines,
  routineUsage,
  saveRoutine,
  setRoutineEnabled,
  testRoutine,
  userTimezone,
  type RoutineRow,
  type RoutineRunRow,
  type ScheduleKind,
} from "@/lib/routines";
import { loadSettings, botsFromSettings } from "@/lib/data";

const lang = "ru" as const;

export default function AutomationsPage() {
  const [routines, setRoutines] = useState<RoutineRow[]>([]);
  const [runs, setRuns] = useState<RoutineRunRow[]>([]);
  const [usage, setUsage] = useState({ used: 0, max: 30 });
  const [botId, setBotId] = useState("a");
  const [editing, setEditing] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [historyFor, setHistoryFor] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [instruction, setInstruction] = useState("");
  const [kind, setKind] = useState<ScheduleKind>("weekdays");
  const [hour, setHour] = useState(8);
  const [minute, setMinute] = useState(0);
  const [weekday, setWeekday] = useState(1);
  const [everyHours, setEveryHours] = useState(2);
  const [custom, setCustom] = useState("0 8 * * 1-5");
  const zone = useSyncExternalStore(() => () => undefined, userTimezone, () => "UTC");
  const readyDates = useSyncExternalStore(() => () => undefined, () => true, () => false);

  async function reload() {
    const [nextRoutines, nextRuns, nextUsage, settings] = await Promise.all([
      listRoutines(),
      listRoutineRuns(),
      routineUsage(),
      loadSettings(),
    ]);
    setRoutines(nextRoutines);
    setRuns(nextRuns);
    setUsage(nextUsage);
    setBotId(botsFromSettings(settings)[0]?.id ?? "a");
  }

  useEffect(() => {
    let cancelled = false;
    async function pull() {
      try {
        const [nextRoutines, nextRuns, nextUsage, settings] = await Promise.all([
          listRoutines(),
          listRoutineRuns(),
          routineUsage(),
          loadSettings(),
        ]);
        if (cancelled) return;
        setRoutines(nextRoutines);
        setRuns(nextRuns);
        setUsage(nextUsage);
        setBotId(botsFromSettings(settings)[0]?.id ?? "a");
      } catch {
        if (!cancelled) setError(t(lang, "routineLoadFail"));
      }
    }
    void pull();
    const timer = window.setInterval(() => void pull(), 2500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  function draftSchedule() {
    return cronFromPicker(kind, hour, minute, weekday, everyHours, custom);
  }

  async function submit() {
    setError("");
    try {
      await saveRoutine({
        name,
        instruction,
        schedule: draftSchedule(),
        timezone: zone,
        scheduleLabel: describeSchedule(draftSchedule(), lang),
      }, botId, editing ?? undefined);
      setName("");
      setInstruction("");
      setEditing(null);
      await reload();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "";
      setError(message.includes("active routine limit") ? t(lang, "routineLimit") : t(lang, "routineSaveFail"));
    }
  }

  function startEdit(routine: RoutineRow) {
    setEditing(routine.id);
    setName(routine.name);
    setInstruction(routine.instruction);
    setKind("cron");
    setCustom(routine.schedule);
  }

  return (
    <main className="h-dvh overflow-auto bg-ink px-4 py-5 pb-[max(20px,var(--safe-bottom))] pt-[max(16px,var(--safe-top))] text-text">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-5 flex items-center gap-3">
          <BackButton
            onBack={editing || historyFor ? () => { setEditing(null); setHistoryFor(null); } : undefined}
          />
          <h1 className="text-[28px] font-semibold">{editing ? t(lang, "edit") : historyFor ? t(lang, "runHistory") : t(lang, "automations")}</h1>
        </div>
        <p className="mb-2 text-[14px] text-mute">{t(lang, "automationsNote")}</p>
        <p className="mb-4 text-[14px]" data-testid="routine-usage">
          {t(lang, "routineUsage", { used: String(usage.used), max: String(usage.max) })}
        </p>
        <div className="mb-5 rounded-[22px] bg-panel p-4">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t(lang, "routineName")}
            className="mb-2 w-full rounded-xl bg-raised px-3 py-2 outline-none"
            data-testid="routine-name"
          />
          <textarea
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            placeholder={t(lang, "routineInstruction")}
            className="mb-2 min-h-20 w-full rounded-xl bg-raised px-3 py-2 outline-none"
            data-testid="routine-instruction"
          />
          <label className="mb-2 block text-[13px] text-mute">{t(lang, "routineSchedule")}</label>
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value as ScheduleKind)}
            className="mb-2 w-full rounded-xl bg-raised px-3 py-2 outline-none"
            data-testid="routine-kind"
          >
            <option value="daily">{t(lang, "scheduleDaily")}</option>
            <option value="weekdays">{t(lang, "scheduleWeekdays")}</option>
            <option value="weekly">{t(lang, "scheduleWeekly")}</option>
            <option value="hours">{t(lang, "scheduleHours")}</option>
            <option value="cron">{t(lang, "scheduleCron")}</option>
          </select>
          {kind !== "hours" && kind !== "cron" && (
            <div className="mb-2 flex gap-2">
              <input type="number" min={0} max={23} value={hour} onChange={(event) => setHour(Number(event.target.value))} className="w-20 rounded-xl bg-raised px-3 py-2 outline-none" aria-label={t(lang, "scheduleHour")} />
              <input type="number" min={0} max={59} value={minute} onChange={(event) => setMinute(Number(event.target.value))} className="w-20 rounded-xl bg-raised px-3 py-2 outline-none" aria-label={t(lang, "scheduleMinute")} />
              {kind === "weekly" && (
                <select value={weekday} onChange={(event) => setWeekday(Number(event.target.value))} className="min-w-0 flex-1 rounded-xl bg-raised px-3 py-2 outline-none">
                  <option value={1}>{t(lang, "monday")}</option>
                  <option value={2}>{t(lang, "tuesday")}</option>
                  <option value={3}>{t(lang, "wednesday")}</option>
                  <option value={4}>{t(lang, "thursday")}</option>
                  <option value={5}>{t(lang, "friday")}</option>
                  <option value={6}>{t(lang, "saturday")}</option>
                  <option value={0}>{t(lang, "sunday")}</option>
                </select>
              )}
            </div>
          )}
          {kind === "hours" && (
            <input type="number" min={1} max={24} value={everyHours} onChange={(event) => setEveryHours(Number(event.target.value))} className="mb-2 w-28 rounded-xl bg-raised px-3 py-2 outline-none" aria-label={t(lang, "scheduleHours")} />
          )}
          {kind === "cron" && (
            <input value={custom} onChange={(event) => setCustom(event.target.value)} className="mb-2 w-full rounded-xl bg-raised px-3 py-2 outline-none" data-testid="routine-cron" />
          )}
          <p className="mb-3 text-[13px] text-mute">{describeSchedule(draftSchedule(), lang)} · {zone}</p>
          <button type="button" onClick={() => void submit()} className="rounded-full bg-white px-4 py-2 text-black" data-testid="routine-save">
            {editing ? t(lang, "save") : t(lang, "add")}
          </button>
        </div>
        {error && <p className="mb-3 text-[14px] text-[#ff7a6e]">{error}</p>}
        {routines.length === 0 && <p className="text-mute">{t(lang, "emptyAutomations")}</p>}
        <div className="space-y-3">
          {routines.map((routine) => (
            <article key={routine.id} className="rounded-[22px] bg-panel p-4" data-testid="routine-item">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{routine.name}</h2>
                  <p className="mt-1 text-[14px] text-mute">{routine.enabled ? t(lang, "routineActive") : t(lang, "routinePaused")}</p>
                </div>
                <button
                  type="button"
                  data-testid="routine-pause"
                  onClick={() => void setRoutineEnabled(routine.id, !routine.enabled).then(reload)}
                  className="grid h-10 w-10 place-items-center rounded-full bg-raised"
                  aria-label={routine.enabled ? t(lang, "pauseRoutine") : t(lang, "resumeRoutine")}
                >
                  {routine.enabled ? <Pause size={16} /> : <Play size={16} />}
                </button>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-[15px]">{routine.instruction}</p>
              <p className="mt-2 text-[14px] text-mute">{describeSchedule(routine.schedule, lang)}</p>
              <p className="mt-1 text-[14px]" data-testid="routine-next">
                {t(lang, "nextRun")}: {readyDates ? formatInZone(routine.next_run_at, routine.timezone || zone, lang) : "—"}
                {routine.timezone ? ` · ${routine.timezone}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" data-testid="routine-test" onClick={() => void testRoutine(routine.id).then(reload)} className="rounded-full bg-white px-3 py-1.5 text-[13px] text-black">
                  {t(lang, "testNow")}
                </button>
                <button type="button" onClick={() => startEdit(routine)} className="rounded-full bg-raised px-3 py-1.5 text-[13px]">
                  {t(lang, "edit")}
                </button>
                <button type="button" data-testid="routine-history" onClick={() => setHistoryFor(historyFor === routine.id ? null : routine.id)} className="rounded-full bg-raised px-3 py-1.5 text-[13px]">
                  {t(lang, "runHistory")}
                </button>
                <button type="button" data-testid="routine-delete" onClick={() => setConfirm(routine.id)} className="grid h-8 w-8 place-items-center rounded-full text-mute" aria-label={t(lang, "deleteRoutine")}>
                  <Trash2 size={15} />
                </button>
              </div>
              {historyFor === routine.id && (
                <div className="mt-3 space-y-2" data-testid="routine-history-list">
                  {runs.filter((run) => run.routine_id === routine.id).length === 0 && <p className="text-[13px] text-mute">{t(lang, "emptyHistory")}</p>}
                  {runs.filter((run) => run.routine_id === routine.id).map((run) => (
                    <div key={run.id} className="rounded-2xl bg-raised px-3 py-2 text-[13px]">
                      <div>{statusLabel(run.status)} · {durationLabel(run.started_at, run.finished_at)}</div>
                      {run.error && <div className="text-mute">{localizeError(run.error)}</div>}
                      {run.output_message_id && routine.chat_id && (
                        <Link href={`/chat?chat=${routine.chat_id}&message=${run.output_message_id}`} className="text-white underline">
                          {t(lang, "openResult")}
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      </div>
      {confirm && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-[22px] bg-panel p-4">
            <p>{t(lang, "confirmDeleteRoutine")}</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirm(null)} className="rounded-full px-3 py-2 text-mute">{t(lang, "cancel")}</button>
              <button
                type="button"
                data-testid="confirm-delete-routine"
                onClick={() => void deleteRoutine(confirm).then(() => { setConfirm(null); return reload(); })}
                className="rounded-full bg-white px-4 py-2 text-black"
              >
                {t(lang, "confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function localizeError(error: string) {
  if (error === "step limit") return "Достигнут лимит шагов.";
  if (error === "rejected") return "Отклонено.";
  if (error === "daily limit") return "Лимит запусков на сегодня исчерпан.";
  if (error === "empty result") return "Пустой ответ.";
  if (error === "credits" || error.startsWith("model 403") || error.includes("кредиты xAI")) return "Закончились кредиты xAI, пополните баланс…";
  if (error.startsWith("model ")) return "Модель вернула ошибку.";
  return error;
}

function statusLabel(status: RoutineRunRow["status"]) {
  const labels: Record<RoutineRunRow["status"], string> = {
    queued: "В очереди",
    running: "Выполняется",
    waiting_approval: "Ждёт подтверждения",
    succeeded: "Готово",
    failed: "Ошибка",
    skipped_limit: "Лимит",
  };
  return labels[status];
}

function durationLabel(started: string | null, finished: string | null) {
  if (!started || !finished) return "—";
  const seconds = Math.max(0, Math.round((new Date(finished).getTime() - new Date(started).getTime()) / 1000));
  return `${seconds} с`;
}
