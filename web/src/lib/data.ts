import { createClient } from "./supabase/client";
import { defaultBots, type Bot, type BotId, type ChatRow, type MessageRow } from "./types";

export async function loadSettings() {
  const supabase = createClient();
  const { data } = await supabase.from("settings").select("*").maybeSingle();
  return data as Record<string, unknown> | null;
}

export function botsFromSettings(settings: Record<string, unknown> | null): Bot[] {
  const fallback = defaultBots();
  const raw = settings?.colleagues;
  if (!Array.isArray(raw) || raw.length === 0) return fallback;
  return fallback.map((bot, index) => {
    const row = (raw as Record<string, unknown>[]).find((item) => item.id === bot.id) ?? (raw as Record<string, unknown>[])[index];
    if (!row) return bot;
    return {
      ...bot,
      name: String(row.name || bot.name).slice(0, 24),
      role: String(row.role || bot.role).slice(0, 40),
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

export async function askCloud(body: Record<string, unknown>) {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  return { status: response.status, json };
}

export async function askVoice() {
  const response = await fetch("/api/voice", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language: "ru" }),
  });
  return { status: response.status, json: await response.json().catch(() => ({})) };
}
