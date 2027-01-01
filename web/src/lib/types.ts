export type BotId = string;

export type Bot = {
  id: BotId;
  name: string;
  role: string;
  accent: string;
  icon: "sparkles" | "star" | "moon" | "heart" | "zap" | "leaf";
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
  { id: "a", name: "Celeste", role: "Помощник", accent: "#3aa0ff", icon: "sparkles", pinned: true },
];

export const extraBotPalette: Array<Pick<Bot, "accent" | "icon">> = [
  { accent: "#ff4fa3", icon: "heart" },
  { accent: "#30d158", icon: "leaf" },
  { accent: "#ffd60a", icon: "star" },
  { accent: "#bf5af2", icon: "moon" },
  { accent: "#ff9f0a", icon: "zap" },
];
