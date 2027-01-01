import { z } from "zod";
import { createClient } from "./supabase/client";
import {
  defaultBots,
  defaultInstruction,
  isMascotId,
  mascotAccent,
  mascotIds,
  nextMascot,
  type Bot,
  type BotId,
  type ChatRow,
  type MascotId,
  type MessageRow,
} from "./types";

const colleagueSchema = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  role: z.string().optional(),
  instruction: z.string().optional(),
  mascot: z.string().optional(),
  pinned: z.boolean().optional(),
  accent: z.string().optional(),
});

const settingsSchema = z.object({
  language: z.string().nullable().optional(),
  onboarded: z.boolean().nullable().optional(),
  colleagues: z.array(colleagueSchema).optional(),
});

const chatSchema = z.object({
  id: z.string(),
  bot_id: z.string(),
  title: z.string(),
  pinned: z.boolean(),
  updated_at: z.string(),
  unread_count: z.number().optional(),
});

const messageSchema = z.object({
  id: z.string(),
  chat_id: z.string(),
  role: z.enum(["user", "assistant", "system", "tool"]),
  kind: z.string(),
  content: z.string(),
  payload: z.record(z.string(), z.unknown()).catch({}),
  created_at: z.string(),
});

export type SettingsView = {
  language?: string | null;
  onboarded?: boolean | null;
  colleagues?: z.infer<typeof colleagueSchema>[];
};

export async function loadSettings(): Promise<SettingsView | null> {
  const supabase = createClient();
  const { data } = await supabase.from("settings").select("*").maybeSingle();
  const parsed = settingsSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export function botsFromSettings(settings: SettingsView | null): Bot[] {
  const fallback = defaultBots();
  const raw = settings?.colleagues;
  if (!raw || raw.length === 0) return fallback;
  const used: MascotId[] = [];
  return raw.map((row, index) => {
    const requested = row.mascot && isMascotId(row.mascot) ? row.mascot : undefined;
    const mascot = requested && !used.includes(requested) ? requested : index === 0 ? "celeste" : nextMascot(used);
    used.push(mascot);
    return {
      id: String(row.id || (index === 0 ? "a" : `bot-${index}`)),
      name: String(row.name || (index === 0 ? "Селеста" : `Бот ${index + 1}`)).slice(0, 24),
      role: String(row.role || fallback[0].role).slice(0, 40),
      instruction: String(row.instruction || defaultInstruction(String(row.name || "Бот"), String(row.role || fallback[0].role))).slice(0, 8000),
      accent: typeof row.accent === "string" && /^#[0-9a-fA-F]{6}$/.test(row.accent) ? row.accent : mascotAccent[mascot],
      mascot,
      pinned: row && "pinned" in row ? row.pinned !== false : true,
    };
  });
}

export async function saveBots(bots: Bot[], extra?: Record<string, unknown>) {
  const colleagues = bots.map((bot) => ({
    id: bot.id,
    name: bot.name,
    role: bot.role,
    instruction: bot.instruction,
    mascot: bot.mascot,
    accent: bot.accent,
    pinned: bot.pinned,
    notifications: true,
  }));
  const sessionClient = await requireSession();
  const { data: userData } = await sessionClient.auth.getUser();
  if (!userData.user) throw new Error("auth");
  const { data, error } = await sessionClient.from("settings").update({ colleagues, ...extra }).eq("user_id", userData.user.id).select("user_id");
  if (error) throw error;
  if (!data?.length) throw new Error("missing");
}

export async function listChats(): Promise<ChatRow[]> {
  const supabase = createClient();
  const { data } = await supabase.from("web_chats").select("*").order("updated_at", { ascending: false });
  return z.array(chatSchema).parse(data ?? []);
}

export async function createChat(botId: BotId, title: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("web_chats")
    .insert({ bot_id: botId, title, pinned: true })
    .select("*")
    .single();
  if (error) throw error;
  return chatSchema.parse(data);
}

export async function updateChat(id: string, patch: Partial<Pick<ChatRow, "title" | "pinned">>) {
  const supabase = createClient();
  await supabase.from("web_chats").update(patch).eq("id", id);
}

async function requireSession() {
  const supabase = createClient();
  const current = await supabase.auth.getSession();
  if (current.data.session) return supabase;
  const refreshed = await supabase.auth.refreshSession();
  if (!refreshed.data.session) throw new Error("auth");
  return supabase;
}

export async function deleteStudyGoal(id: string) {
  const supabase = await requireSession();
  const { data, error } = await supabase.from("study_goals").delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("missing");
}

export async function deleteChat(id: string) {
  const supabase = await requireSession();
  const { data, error } = await supabase.from("web_chats").delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("missing");
}

export async function signStoredFile(path: string) {
  if (!path) return "";
  const supabase = createClient();
  const { data } = await supabase.storage.from("ybot-files").createSignedUrl(path, 60 * 60 * 24);
  return data?.signedUrl ?? "";
}

async function withFreshFiles(rows: MessageRow[]) {
  return await Promise.all(rows.map(async (row) => {
    const path = typeof row.payload.path === "string" ? row.payload.path : "";
    if (!path) return row;
    const url = await signStoredFile(path);
    if (!url) return row;
    return { ...row, payload: { ...row.payload, image: row.kind === "image" || String(row.payload.mime ?? "").startsWith("image/") ? url : row.payload.image, url } };
  }));
}

export async function listMessages(chatId: string): Promise<MessageRow[]> {
  const supabase = createClient();
  const { data } = await supabase
    .from("web_messages")
    .select("*")
    .eq("chat_id", chatId)
    .order("created_at", { ascending: true });
  const rows = await withFreshFiles(z.array(messageSchema).parse(data ?? []));
  const emptyIds = rows.filter((row) => row.role === "assistant" && !row.content.trim() && typeof row.payload.image !== "string").map((row) => row.id);
  if (emptyIds.length) await deleteMessages(emptyIds);
  return rows.filter((row) => !emptyIds.includes(row.id));
}

export async function searchMessageChatIds(query: string): Promise<string[]> {
  const needle = query.trim();
  if (!needle) return [];
  const supabase = createClient();
  const { data } = await supabase.from("web_messages").select("chat_id").ilike("content", `%${needle}%`).limit(80);
  const ids = ((data ?? []) as Array<{ chat_id: string }>).map((row) => row.chat_id);
  return [...new Set(ids)];
}

export async function listLibraryMessages(): Promise<MessageRow[]> {
  const supabase = createClient();
  const { data } = await supabase
    .from("web_messages")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = await withFreshFiles(z.array(messageSchema).parse(data ?? []));
  return rows.filter((row) => {
    const saved = (row.payload as Record<string, unknown>).saved === true;
    return saved || row.kind === "image" || row.kind === "file";
  });
}

export async function uploadUserFile(file: File) {
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) throw new Error("auth");
  const ext = file.name.split(".").pop()?.replace(/[^a-z0-9]/gi, "").slice(0, 8) || "bin";
  const path = `${userData.user.id}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("ybot-files").upload(path, file, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (error) throw error;
  return { path, url: await signStoredFile(path) };
}

export async function addMessage(row: Omit<MessageRow, "id" | "created_at">) {
  const supabase = createClient();
  const { data, error } = await supabase.from("web_messages").insert(row).select("*").single();
  if (error) throw error;
  await supabase.from("web_chats").update({ updated_at: new Date().toISOString() }).eq("id", row.chat_id);
  return messageSchema.parse(data);
}

export async function updateMessage(id: string, content: string, payload?: Record<string, unknown>) {
  const supabase = createClient();
  await supabase.from("web_messages").update(payload ? { content, payload } : { content }).eq("id", id);
}

export async function deleteMessages(ids: string[]) {
  if (!ids.length) return;
  const supabase = await requireSession();
  const { error } = await supabase.from("web_messages").delete().in("id", ids);
  if (error) throw error;
}

export async function askCloud(body: Record<string, unknown>, signal?: AbortSignal) {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const json: unknown = await response.json().catch(() => null);
  return { status: response.status, json };
}

const streamEventSchema = z.object({
  delta: z.string().optional(),
  text: z.string().optional(),
  done: z.boolean().optional(),
  status: z.string().optional(),
  error: z.string().optional(),
  image: z.object({
    prompt: z.string().optional(),
    path: z.string().optional(),
    url: z.string().optional(),
    mime: z.string().optional(),
    b64: z.string().optional(),
  }).optional(),
  question: z.object({
    title: z.string(),
    options: z.array(z.string()),
    multi: z.boolean().optional(),
  }).optional(),
  step: z.object({
    id: z.string(),
    kind: z.string(),
    label: z.string(),
    detail: z.string().optional(),
    phase: z.enum(["start", "end"]),
    durationMs: z.number().optional(),
  }).optional(),
  routine: z.object({
    name: z.string(),
    instruction: z.string(),
    schedule: z.string(),
    timezone: z.string(),
    scheduleLabel: z.string().optional(),
  }).optional(),
  sources: z.array(z.object({
    url: z.string(),
    title: z.string(),
    domain: z.string(),
  })).optional(),
});

export type StreamResult = {
  status: number;
  text: string;
  error?: string;
  image?: z.infer<typeof streamEventSchema>["image"];
  question?: z.infer<typeof streamEventSchema>["question"];
  routine?: z.infer<typeof streamEventSchema>["routine"];
  sources?: z.infer<typeof streamEventSchema>["sources"];
  steps?: Array<z.infer<typeof streamEventSchema>["step"]>;
};

export async function askCloudStream(
  body: Record<string, unknown>,
  signal: AbortSignal | undefined,
  onDelta: (text: string) => void,
  onStatus?: (status: string) => void,
  onStep?: (step: NonNullable<z.infer<typeof streamEventSchema>["step"]>) => void,
): Promise<StreamResult> {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, stream: true }),
    signal,
  });
  const type = response.headers.get("content-type") ?? "";
  if (!type.includes("text/event-stream") || !response.body) {
    const payload = await response.json().catch(() => null) as { error?: string; status?: number } | null;
    const credits = payload?.error === "credits" || payload?.status === 403 || response.status === 403;
    return { status: response.status, text: "", error: credits ? "credits" : "stream" };
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let image: StreamResult["image"];
  let question: StreamResult["question"];
  let routine: StreamResult["routine"];
  let sources: StreamResult["sources"];
  const steps: NonNullable<StreamResult["steps"]> = [];
  let error = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      const line = part.split("\n").find((item) => item.startsWith("data:"));
      if (!line) continue;
      try {
        const parsed: unknown = JSON.parse(line.slice(5).trim());
        const event = streamEventSchema.safeParse(parsed);
        if (!event.success) continue;
        if (event.data.delta) {
          text += event.data.delta;
          onDelta(text);
        }
        if (event.data.text && event.data.done) text = event.data.text || text;
        if (event.data.status) onStatus?.(event.data.status);
        if (event.data.step) {
          steps.push(event.data.step);
          onStep?.(event.data.step);
        }
        if (event.data.image) image = event.data.image;
        if (event.data.question) question = event.data.question;
        if (event.data.routine) routine = event.data.routine;
        if (event.data.sources) sources = event.data.sources;
        if (event.data.error) error = event.data.error;
      } catch {
        // Ignore malformed proxy chunks.
      }
    }
  }
  return { status: response.status, text, image, question, routine, sources, steps, error: error || undefined };
}

export type BotMemory = {
  id: string;
  bot_id: string;
  content: string;
  updated_at: string;
};

export async function listBotMemories(botId: string): Promise<BotMemory[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("bot_memories")
    .select("id, bot_id, content, updated_at")
    .eq("bot_id", botId)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as BotMemory[];
}

export async function saveBotMemory(botId: string, content: string, id?: string) {
  const supabase = createClient();
  const text = content.trim().slice(0, 500);
  if (!text) return;
  if (id) {
    const { error } = await supabase.from("bot_memories").update({ content: text, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from("bot_memories").insert({ bot_id: botId, content: text });
  if (error) throw error;
}

export async function deleteBotMemory(id: string) {
  const supabase = await requireSession();
  const { data, error } = await supabase.from("bot_memories").delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("missing");
}

export async function askVoice(language: "ru" | "en") {
  const response = await fetch("/api/voice", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language, web: true }),
  });
  const json: unknown = await response.json().catch(() => null);
  return { status: response.status, json };
}

export async function transcribeAudio(audio: string, mime: string, language: "ru" | "en") {
  const response = await fetch("/api/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ audio, mime, language }),
  });
  const json: unknown = await response.json().catch(() => null);
  const parsed = z.object({ text: z.string() }).safeParse(json);
  return { status: response.status, text: parsed.success ? parsed.data.text : "" };
}

export { mascotIds };
