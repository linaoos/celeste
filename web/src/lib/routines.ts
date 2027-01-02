import { z } from "zod";
import { createClient } from "./supabase/client";
import { normalizeSchedule } from "./schedule";

export type ScheduleKind = "daily" | "weekdays" | "weekly" | "hours" | "cron";

export type RoutineDraft = {
  name: string;
  instruction: string;
  schedule: string;
  timezone: string;
  scheduleLabel: string;
};

const routineSchema = z.object({
  id: z.string(),
  bot_id: z.string(),
  name: z.string(),
  instruction: z.string(),
  schedule: z.string(),
  timezone: z.string(),
  enabled: z.boolean(),
  next_run_at: z.string().nullable(),
  last_run_at: z.string().nullable(),
  chat_id: z.string().nullable(),
  created_at: z.string(),
});

const runSchema = z.object({
  id: z.string(),
  routine_id: z.string(),
  status: z.enum(["queued", "running", "waiting_approval", "succeeded", "failed", "skipped_limit"]),
  trigger: z.string(),
  started_at: z.string().nullable(),
  finished_at: z.string().nullable(),
  output_message_id: z.string().nullable(),
  error: z.string().nullable(),
  created_at: z.string(),
});

const secretSchema = z.object({
  id: z.string(),
  name: z.string(),
  created_at: z.string(),
});

export type RoutineRow = z.infer<typeof routineSchema>;
export type RoutineRunRow = z.infer<typeof runSchema>;
export type UserSecretRow = z.infer<typeof secretSchema>;

export function userTimezone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Moscow";
}

export function cronFromPicker(kind: ScheduleKind, hour: number, minute: number, weekday: number, everyHours: number, custom: string) {
  const safeHour = Math.min(23, Math.max(0, hour));
  const safeMinute = Math.min(59, Math.max(0, minute));
  if (kind === "daily") return `${safeMinute} ${safeHour} * * *`;
  if (kind === "weekdays") return `${safeMinute} ${safeHour} * * 1-5`;
  if (kind === "weekly") return `${safeMinute} ${safeHour} * * ${Math.min(6, Math.max(0, weekday))}`;
  if (kind === "hours") return `0 */${Math.max(1, everyHours)} * * *`;
  return custom.trim();
}

export function describeSchedule(schedule: string, lang: "ru" | "en") {
  const cron = schedule.trim();
  const daily = cron.match(/^(\d+) (\d+) \* \* \*$/);
  if (daily) return lang === "en" ? `Every day at ${pad(daily[2])}:${pad(daily[1])}` : `Каждый день в ${pad(daily[2])}:${pad(daily[1])}`;
  const weekdays = cron.match(/^(\d+) (\d+) \* \* 1-5$/);
  if (weekdays) return lang === "en" ? `Weekdays at ${pad(weekdays[2])}:${pad(weekdays[1])}` : `По будням в ${pad(weekdays[2])}:${pad(weekdays[1])}`;
  const weekly = cron.match(/^(\d+) (\d+) \* \* ([0-6])$/);
  if (weekly) {
    const days = lang === "en"
      ? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
      : ["воскресенье", "понедельник", "вторник", "среду", "четверг", "пятницу", "субботу"];
    const day = days[Number(weekly[3])] ?? weekly[3];
    return lang === "en" ? `Every ${day} at ${pad(weekly[2])}:${pad(weekly[1])}` : `Каждый ${day} в ${pad(weekly[2])}:${pad(weekly[1])}`;
  }
  const hours = cron.match(/^0 \*\/(\d+) \* \* \*$/);
  if (hours) return lang === "en" ? `Every ${hours[1]} hours` : `Каждые ${hours[1]} ч`;
  const once = cron.match(/^ONCE:(.+)$/i);
  if (once) return lang === "en" ? `Once at ${once[1].replace("T", " ")}` : `Один раз ${once[1].replace("T", " ")}`;
  return cron;
}

function pad(value: string) {
  return value.padStart(2, "0");
}

export function formatInZone(iso: string | null, timeZone: string, lang: "ru" | "en") {
  if (!iso) return lang === "en" ? "Not scheduled" : "Не запланировано";
  return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "ru-RU", {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export async function listRoutines() {
  const supabase = createClient();
  const { data, error } = await supabase.from("routines").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return z.array(routineSchema).parse(data ?? []);
}

export async function saveRoutine(draft: RoutineDraft, botId: string, id?: string) {
  const supabase = createClient();
  const row = {
    bot_id: botId,
    name: draft.name.trim().slice(0, 120),
    instruction: draft.instruction.trim().slice(0, 4000),
    schedule: normalizeSchedule(draft.schedule),
    timezone: draft.timezone,
  };
  if (id) {
    const { error } = await supabase.from("routines").update(row).eq("id", id);
    if (error) throw new Error(error.message);
    return;
  }
  const { error } = await supabase.from("routines").insert({ ...row, enabled: true });
  if (error) throw new Error(error.message);
}

export async function setRoutineEnabled(id: string, enabled: boolean) {
  const supabase = createClient();
  const { error } = await supabase.from("routines").update({ enabled }).eq("id", id);
  if (error) throw error;
}

export async function deleteRoutine(id: string) {
  const supabase = createClient();
  const { error } = await supabase.from("routines").delete().eq("id", id);
  if (error) throw error;
}

export async function testRoutine(id: string) {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("request_routine_run", { target: id });
  if (error) throw error;
  return typeof data === "string" ? data : null;
}

export async function listRoutineRuns(routineId?: string) {
  const supabase = createClient();
  let query = supabase.from("routine_runs").select("*").order("created_at", { ascending: false }).limit(40);
  if (routineId) query = query.eq("routine_id", routineId);
  const { data, error } = await query;
  if (error) throw error;
  return z.array(runSchema).parse(data ?? []);
}

export async function routineUsage() {
  const supabase = createClient();
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const [{ data: limits }, { count, error }] = await Promise.all([
    supabase.from("routine_limits").select("max_runs_per_day").eq("id", 1).maybeSingle(),
    supabase
      .from("routine_runs")
      .select("id", { count: "exact", head: true })
      .gte("created_at", start.toISOString())
      .neq("status", "skipped_limit"),
  ]);
  if (error) throw error;
  const max = typeof limits?.max_runs_per_day === "number" ? limits.max_runs_per_day : 30;
  return { used: count ?? 0, max };
}

export async function resolveApproval(runId: string, approved: boolean) {
  const supabase = createClient();
  const { error } = await supabase.rpc("resolve_routine_approval", { run: runId, approved });
  if (error) throw error;
}

export async function listUserSecrets() {
  const supabase = createClient();
  const { data, error } = await supabase.from("user_secrets").select("id, name, created_at").order("created_at", { ascending: false });
  if (error) throw error;
  return z.array(secretSchema).parse(data ?? []);
}

export async function saveUserSecret(name: string, value: string) {
  const supabase = createClient();
  const { error } = await supabase.rpc("save_user_secret", { secret_name: name, secret_value: value });
  if (error) throw error;
}

export async function deleteUserSecret(name: string) {
  const supabase = createClient();
  const { error } = await supabase.rpc("delete_user_secret", { secret_name: name });
  if (error) throw error;
}

export async function markChatRead(chatId: string) {
  const supabase = createClient();
  await supabase.from("web_chats").update({ unread_count: 0 }).eq("id", chatId);
}
