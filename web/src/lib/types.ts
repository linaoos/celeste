export type BotId = string;

export const mascotIds = ["celeste", "mira", "nova", "sol", "luna", "vega"] as const;
export type MascotId = (typeof mascotIds)[number];

export type Bot = {
  id: BotId;
  name: string;
  role: string;
  instruction: string;
  accent: string;
  mascot: MascotId;
  pinned: boolean;
};

export function defaultInstruction(name: string, role: string) {
  return `Ты ${name}. ${role || "Помощник"}. Отвечай ясно, по делу и на языке пользователя. Помни устойчивые факты о человеке.`;
}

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

export function pendingQuestion(rows: MessageRow[]): Question | null {
  const last = [...rows].reverse().find((item) => item.role === "user" || item.role === "assistant");
  if (!last || last.role !== "assistant" || last.kind !== "question") return null;
  const options = Array.isArray(last.payload.options)
    ? last.payload.options.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
  if (!last.content.trim() || options.length < 2) return null;
  return {
    title: last.content,
    options,
    allowOther: last.payload.allowOther !== false,
    multi: last.payload.multi === true,
  };
}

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
  { id: "a", name: "Селеста", role: "Помощник", instruction: defaultInstruction("Селеста", "Помощник"), accent: mascotAccent.celeste, mascot: "celeste", pinned: true },
];
