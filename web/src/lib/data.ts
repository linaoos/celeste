import { z } from "zod";
import { createClient } from "./supabase/client";
import {
  defaultBots,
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
  mascot: z.string().optional(),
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
      name: String(row.name || (index === 0 ? "Celeste" : `Бот ${index + 1}`)).slice(0, 24),
      role: String(row.role || fallback[0].role).slice(0, 40),
      accent: mascotAccent[mascot],
      mascot,
      pinned: true,
    };
  });
}

export async function saveBots(bots: Bot[], extra?: Record<string, unknown>) {
  const supabase = createClient();
  const colleagues = bots.map((bot) => ({
    id: bot.id,
    name: bot.name,
    role: bot.role,
    mascot: bot.mascot,
    notifications: true,
  }));
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return;
  await supabase.from("settings").update({ colleagues, ...extra }).eq("user_id", userData.user.id);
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

export async function deleteChat(id: string) {
  const supabase = createClient();
  await supabase.from("web_chats").delete().eq("id", id);
}

export async function listMessages(chatId: string): Promise<MessageRow[]> {
  const supabase = createClient();
  const { data } = await supabase
    .from("web_messages")
    .select("*")
    .eq("chat_id", chatId)
    .order("created_at", { ascending: true });
  return z.array(messageSchema).parse(data ?? []);
}

export async function addMessage(row: Omit<MessageRow, "id" | "created_at">) {
  const supabase = createClient();
  const { data, error } = await supabase.from("web_messages").insert(row).select("*").single();
  if (error) throw error;
  await supabase.from("web_chats").update({ updated_at: new Date().toISOString() }).eq("id", row.chat_id);
  return messageSchema.parse(data);
}

export async function updateMessage(id: string, content: string) {
  const supabase = createClient();
  await supabase.from("web_messages").update({ content }).eq("id", id);
}

export async function deleteMessages(ids: string[]) {
  if (!ids.length) return;
  const supabase = createClient();
  await supabase.from("web_messages").delete().in("id", ids);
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
});

export async function askCloudStream(
  body: Record<string, unknown>,
  signal: AbortSignal | undefined,
  onDelta: (text: string) => void,
) {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, stream: true }),
    signal,
  });
  const type = response.headers.get("content-type") ?? "";
  if (!type.includes("text/event-stream") || !response.body) {
    const json: unknown = await response.json().catch(() => null);
    return { status: response.status, json, text: "" };
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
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
      } catch {
        // Ignore malformed proxy chunks.
      }
    }
  }
  return { status: response.status, json: {}, text };
}

export async function askVoice() {
  const response = await fetch("/api/voice", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language: "ru" }),
  });
  const json: unknown = await response.json().catch(() => null);
  return { status: response.status, json };
}

export { mascotIds };
