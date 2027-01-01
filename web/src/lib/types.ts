export type BotId = "a" | "b";

export type Bot = {
  id: BotId;
  name: string;
  role: string;
  accent: string;
  shape: "star" | "kite" | "drop" | "hex";
  pinned: boolean;
};

export type ChatRow = {
  id: string;
  bot_id: BotId;
  title: string;
  pinned: boolean;
  updated_at: string;
};

export type MessageRow = {
  id: string;
  chat_id: string;
  role: "user" | "assistant" | "system" | "tool";
  kind: string;
  content: string;
  payload: Record<string, unknown>;
  created_at: string;
};

export type Question = {
  title: string;
  options: string[];
  allowOther: boolean;
};

export const defaultBots = (): Bot[] => [
  { id: "a", name: "Ybot", role: "Помощник", accent: "#3d7eff", shape: "star", pinned: true },
  { id: "b", name: "Напарник", role: "Помощник", accent: "#ff4fa3", shape: "kite", pinned: true },
];
