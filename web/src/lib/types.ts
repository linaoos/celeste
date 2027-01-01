export type BotId = string;

export const mascotIds = ["celeste", "mira", "nova", "sol", "luna", "vega"] as const;
export type MascotId = (typeof mascotIds)[number];

export type Bot = {
  id: BotId;
  name: string;
  role: string;
  accent: string;
  mascot: MascotId;
  pinned: boolean;
};

export type ChatRow = {
  id: string;
  bot_id: BotId;
  title: string;
  pinned: boolean;
  updated_at: string;
  unread_count?: number;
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

export const mascotLabel: Record<MascotId, string> = {
  celeste: "Селеста",
  mira: "Мира",
  nova: "Нова",
  sol: "Соль",
  luna: "Луна",
  vega: "Вега",
};

export const mascotAccent: Record<MascotId, string> = {
  celeste: "#7ec8ff",
  mira: "#5ee0c0",
  nova: "#ffd84a",
  sol: "#ff7a6e",
  luna: "#c9a6ff",
  vega: "#ff9a3c",
};

export function isMascotId(value: string): value is MascotId {
  return (mascotIds as readonly string[]).includes(value);
}

export function nextMascot(used: MascotId[]): MascotId {
  return mascotIds.find((id) => !used.includes(id)) ?? mascotIds[used.length % mascotIds.length];
}

export const defaultBots = (): Bot[] => [
  { id: "a", name: "Селеста", role: "Помощник", accent: mascotAccent.celeste, mascot: "celeste", pinned: true },
];
