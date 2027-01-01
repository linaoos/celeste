import { createClient } from "./supabase/client";
import { defaultBots, extraBotPalette, type Bot, type BotId, type ChatRow, type MessageRow } from "./types";

export async function loadSettings() {
  const supabase = createClient();
  const { data } = await supabase.from("settings").select("*").maybeSingle();
  return data as Record<string, unknown> | null;
}

export function botsFromSettings(settings: Record<string, unknown> | null): Bot[] {
  const fallback = defaultBots();
  const raw = settings?.colleagues;
  if (!Array.isArray(raw) || raw.length === 0) return fallback;
  return (raw as Record<string, unknown>[]).map((row, index) => {
    const palette = extraBotPalette[index % extraBotPalette.length];
    const base = fallback[0];
    return {
      id: String(row.id || (index === 0 ? "a" : `bot-${index}`)),
      name: String(row.name || (index === 0 ? "Celeste" : `Бот ${index + 1}`)).slice(0, 24),
      role: String(row.role || base.role).slice(0, 40),
      accent: index === 0 ? base.accent : palette.accent,
      icon: index === 0 ? base.icon : palette.icon,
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
    accent: bot.id === "a" ? 4282220287 : 4294922147,
    notifications: true,
  }));
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return;
  await supabase.from("settings").update({ colleagues, ...extra }).eq("user_id", userData.user.id);
}

export async function listChats() {
  const supabase = createClient();
  const { data } = await supabase.from("web_chats").select("*").order("updated_at", { ascending: false });
  return (data ?? []) as ChatRow[];
}

export async function createChat(botId: BotId, title: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("web_chats")
    .insert({ bot_id: botId, title, pinned: true })
    .select("*")
    .single();
  if (error) throw error;
  return data as ChatRow;
}

export async function updateChat(id: string, patch: Partial<Pick<ChatRow, "title" | "pinned">>) {
  const supabase = createClient();
  await supabase.from("web_chats").update(patch).eq("id", id);
}

export async function deleteChat(id: string) {
  const supabase = createClient();
  await supabase.from("web_chats").delete().eq("id", id);
}

export async function listMessages(chatId: string) {
  const supabase = createClient();
  const { data } = await supabase
    .from("web_messages")
    .select("*")
    .eq("chat_id", chatId)
    .order("created_at", { ascending: true });
  return (data ?? []) as MessageRow[];
}

export async function addMessage(row: Omit<MessageRow, "id" | "created_at">) {
  const supabase = createClient();
  const { data, error } = await supabase.from("web_messages").insert(row).select("*").single();
  if (error) throw error;
  await supabase.from("web_chats").update({ updated_at: new Date().toISOString() }).eq("id", row.chat_id);
  return data as MessageRow;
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
  const json = await response.json().catch(() => ({}));
  return { status: response.status, json };
}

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
    const json = await response.json().catch(() => ({}));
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
        const event = JSON.parse(line.slice(5).trim());
        if (typeof event.delta === "string") {
          text += event.delta;
          onDelta(text);
        }
        if (typeof event.text === "string" && event.done) text = event.text || text;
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
  return { status: response.status, json: await response.json().catch(() => ({})) };
}
