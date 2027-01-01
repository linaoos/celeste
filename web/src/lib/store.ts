"use client";

import { create } from "zustand";
import { defaultBots, type Bot, type BotId, type ChatRow, type MessageRow, type Question } from "./types";
import type { Lang } from "./i18n";

type State = {
  lang: Lang;
  bots: Bot[];
  activeBot: BotId;
  chats: ChatRow[];
  messages: MessageRow[];
  activeChat: string | null;
  drawer: boolean;
  question: Question | null;
  busy: boolean;
  preview: boolean;
  setLang: (lang: Lang) => void;
  setBots: (bots: Bot[]) => void;
  setActiveBot: (id: BotId) => void;
  setChats: (chats: ChatRow[]) => void;
  setMessages: (messages: MessageRow[] | ((prev: MessageRow[]) => MessageRow[])) => void;
  setActiveChat: (id: string | null) => void;
  setDrawer: (open: boolean) => void;
  setQuestion: (question: Question | null) => void;
  setBusy: (busy: boolean) => void;
  setPreview: (preview: boolean) => void;
};

export const useApp = create<State>((set) => ({
  lang: "ru",
  bots: defaultBots(),
  activeBot: "a",
  chats: [],
  messages: [],
  activeChat: null,
  drawer: false,
  question: null,
  busy: false,
  preview: false,
  setLang: (lang) => set({ lang }),
  setBots: (bots) => set({ bots }),
  setActiveBot: (activeBot) => set({ activeBot }),
  setChats: (chats) => set({ chats }),
  setMessages: (messages) =>
    set((state) => ({
      messages: typeof messages === "function" ? messages(state.messages) : messages,
    })),
  setActiveChat: (activeChat) => set({ activeChat }),
  setDrawer: (drawer) => set({ drawer }),
  setQuestion: (question) => set({ question }),
  setBusy: (busy) => set({ busy }),
  setPreview: (preview) => set({ preview }),
}));
