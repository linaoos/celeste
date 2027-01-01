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
  multi?: boolean;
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
  celeste: "#3aa0ff",
  mira: "#2ec4b6",
  nova: "#f5c518",
  sol: "#ff8a2a",
  luna: "#c9a6ff",
  vega: "#ff6eb4",
};

function luminance(hex: string) {
  const channel = (start: number) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

function contrast(a: number, b: number) {
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

export function inkOn(accent: string) {
  const hex = accent.replace("#", "");
  if (hex.length !== 6) return "#111111";
  const background = luminance(hex);
  const dark = luminance("111111");
  return contrast(background, dark) >= contrast(background, 1) ? "#111111" : "#ffffff";
}

export function isMascotId(value: string): value is MascotId {
  return (mascotIds as readonly string[]).includes(value);
}

export function nextMascot(used: MascotId[]): MascotId {
  return mascotIds.find((id) => !used.includes(id)) ?? mascotIds[used.length % mascotIds.length];
}

export const defaultBots = (): Bot[] => [
  { id: "a", name: "Селеста", role: "Помощник", accent: mascotAccent.celeste, mascot: "celeste", pinned: true },
];
