"use client";

import { Menu, MoreVertical, SquarePen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Composer } from "./composer";
import { Mascot } from "./mascot";
import { QuestionCard } from "./question-card";
import { Sidebar } from "./sidebar";
import {
  addMessage,
  askCloud,
  askVoice,
  botsFromSettings,
  createChat,
  listChats,
  listMessages,
  loadSettings,
  saveBots,
} from "@/lib/data";
import { t } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { BotId, MessageRow } from "@/lib/types";
import { createClient } from "@/lib/supabase/client";

export function AppShell({ preview = false }: { preview?: boolean }) {
  const router = useRouter();
  const state = useApp();
  const {
    lang, bots, activeBot, chats, messages, activeChat, question, busy,
    setLang, setBots, setActiveBot, setChats, setMessages, setActiveChat,
    setDrawer, setQuestion, setBusy, setPreview,
  } = state;
  const bot = bots.find((item) => item.id === activeBot) ?? bots[0];
  const scroller = useRef<HTMLDivElement>(null);
  const [voiceNote, setVoiceNote] = useState("");

  useEffect(() => {
    setPreview(preview);
    if (preview) {
      seedPreview();
      return;
    }
    void boot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages, question]);

  async function boot() {
    const settings = await loadSettings();
    if (settings?.language === "en" || settings?.language === "ru") setLang(settings.language);
    const nextBots = botsFromSettings(settings);
    setBots(nextBots);
    if (settings && settings.onboarded === false) {
      router.replace("/onboarding");
      return;
    }
    const rows = await listChats();
    setChats(rows);
    const current = rows.find((row) => row.bot_id === activeBot) ?? rows[0];
    if (current) {
      setActiveChat(current.id);
      setActiveBot(current.bot_id);
      setMessages(await listMessages(current.id));
    }
  }

  function seedPreview() {
    setBots([
      { id: "a", name: "Ybot", role: "Помощник", accent: "#5ac8fa", shape: "star", pinned: true },
      { id: "b", name: "Вега", role: "Поиск и исследования", accent: "#ff4fa3", shape: "kite", pinned: true },
    ]);
    setActiveBot("b");
    setChats([
      { id: "p1", bot_id: "a", title: "Утренний план", pinned: true, updated_at: new Date().toISOString() },
      { id: "p2", bot_id: "b", title: "Разбор почты", pinned: false, updated_at: new Date().toISOString() },
    ]);
    setActiveChat("p2");
    setMessages([
      msg("m1", "p2", "assistant", "text", t("ru", "greet", { name: "Вега" })),
    ]);
    setQuestion({
      title: t("ru", "purposeAsk"),
      options: [t("ru", "mail"), t("ru", "calendar"), t("ru", "research"), t("ru", "shopping"), t("ru", "code"), t("ru", "other")],
      allowOther: true,
    });
  }

  async function openBot(id: BotId) {
    setActiveBot(id);
    setDrawer(false);
    if (preview) {
      setQuestion(null);
      setMessages([msg("g", "p", "assistant", "text", t(lang, "greet", { name: bots.find((b) => b.id === id)?.name ?? "Ybot" }))]);
      return;
    }
    const existing = chats.find((chat) => chat.bot_id === id);
    if (existing) {
      setActiveChat(existing.id);
      setMessages(await listMessages(existing.id));
    } else {
      await newChat(id);
    }
  }

  async function newChat(id: BotId = activeBot) {
    setDrawer(false);
    setQuestion(null);
    const name = bots.find((bot) => bot.id === id)?.name ?? "Ybot";
    if (preview) {
      setMessages([msg("n", "p", "assistant", "text", t(lang, "greet", { name }))]);
      return;
    }
    const chat = await createChat(id, name);
    const hello = await addMessage({
      chat_id: chat.id,
      role: "assistant",
      kind: "text",
      content: t(lang, "greet", { name }),
      payload: {},
    });
    setChats(await listChats());
    setActiveChat(chat.id);
    setActiveBot(id);
    setMessages([hello]);
  }

  async function send(text: string, file?: File) {
    if (busy) return;
    setBusy(true);
    setQuestion(null);
    try {
      if (preview) {
        setMessages((prev) => [
          ...prev,
          msg(crypto.randomUUID(), "p", "user", "text", text),
          msg(crypto.randomUUID(), "p", "tool", "status", t(lang, "thinking")),
          msg(crypto.randomUUID(), "p", "assistant", "text", lang === "en" ? "Preview reply: I saved that and can take the next step." : "Предпросмотр: я сохранил запрос и могу сделать следующий шаг."),
        ]);
        return;
      }
      let chatId = activeChat;
      if (!chatId) {
        const chat = await createChat(activeBot, text.slice(0, 48));
        chatId = chat.id;
        setActiveChat(chatId);
      }
      const user = await addMessage({ chat_id: chatId, role: "user", kind: file ? "file" : "text", content: text, payload: file ? { name: file.name } : {} });
      setMessages((prev) => [...prev, user]);
      await runTurn(chatId, text, file);
      setChats(await listChats());
    } catch {
      setMessages((prev) => [...prev, msg(crypto.randomUUID(), activeChat ?? "x", "system", "text", t(lang, "chatError"))]);
    } finally {
      setBusy(false);
    }
  }

  async function runTurn(chatId: string, text: string, file?: File) {
    const history = [...messages, { content: text, role: "user" as const }]
      .slice(-12)
      .map((item) => `${item.role}: ${item.content}`)
      .join("\n");
    let image = "";
    if (file && file.type.startsWith("image/")) {
      image = await fileToJpeg(file);
    }
    let input = history;
    for (let step = 0; step < 4; step++) {
      const tool = await addMessage({ chat_id: chatId, role: "tool", kind: "status", content: t(lang, "thinking"), payload: {} });
      setMessages((prev) => [...prev, tool]);
      const { status, json } = await askCloud({
        input,
        language: lang,
        limit: 40,
        core: true,
        screen: false,
        colleague: bot.name,
        colleague_id: bot.id,
        role: bot.role,
        image,
      });
      image = "";
      if (status === 403) {
        await push(chatId, "system", t(lang, "ownerOnly"));
        return;
      }
      if (status >= 400) {
        await push(chatId, "system", t(lang, "chatError"));
        return;
      }
      const name = String(json.name ?? "");
      const args = (json.args ?? {}) as Record<string, string>;
      if (name === "speak" || (!name && args.text)) {
        await push(chatId, "assistant", args.text || String(json.text ?? ""));
        return;
      }
      if (name === "show_card") {
        await push(chatId, "assistant", `${args.title}\n${args.markdown}`, "card");
        return;
      }
      if (name === "ask_user") {
        setQuestion({ title: args.question || t(lang, "purposeAsk"), options: [t(lang, "other")], allowOther: true });
        await push(chatId, "assistant", args.question || "");
        return;
      }
      if (name === "web_search") {
        const search = await askCloud({ search: args.query || text, language: lang });
        input = `${history}\nsearch: ${search.json?.args?.text ?? ""}`;
        continue;
      }
      if (name === "remember" && args.text) {
        const supabase = createClient();
        await supabase.from("memories").insert({ content: args.text.slice(0, 300) });
        await push(chatId, "tool", args.text, "status");
        return;
      }
      if (name === "show_visual") {
        await push(chatId, "assistant", `${args.title}\n${args.spec}`, "card");
        return;
      }
      await push(chatId, "system", t(lang, "phoneOnly"));
      return;
    }
  }

  async function push(chatId: string, role: MessageRow["role"], content: string, kind = "text") {
    const row = await addMessage({ chat_id: chatId, role, kind, content, payload: {} });
    setMessages((prev) => [...prev.filter((item) => item.kind !== "status" || item.role !== "tool"), row]);
  }

  async function renameActive() {
    const next = window.prompt(t(lang, "nameAsk"), bot.name)?.trim();
    if (!next) return;
    const updated = bots.map((item) => (item.id === bot.id ? { ...item, name: next.slice(0, 24) } : item));
    setBots(updated);
    if (!preview) await saveBots(updated);
    const line = `${t(lang, "renamed")} ${next}`;
    if (preview) {
      setMessages((prev) => [...prev, msg(crypto.randomUUID(), "p", "system", "text", line), msg(crypto.randomUUID(), "p", "tool", "status", t(lang, "updatingProfile"))]);
      return;
    }
    if (activeChat) {
      await push(activeChat, "tool", t(lang, "updatingProfile"), "status");
      await push(activeChat, "system", line);
    }
  }

  const stamp = useMemo(() => {
    const now = new Date();
    return `${t(lang, "today")} ${now.toLocaleTimeString(lang === "en" ? "en-US" : "ru-RU", { hour: "numeric", minute: "2-digit" })}`;
  }, [lang]);

  return (
    <div className="flex min-h-dvh bg-ink text-text">
      <Sidebar
        onNewChat={() => void newChat()}
        onPickBot={(id) => void openBot(id)}
        onPickChat={(id) => {
          const chat = chats.find((item) => item.id === id);
          if (!chat) return;
          setActiveChat(id);
          setActiveBot(chat.bot_id);
          setDrawer(false);
          if (!preview) void listMessages(id).then(setMessages);
        }}
      />
      <section className="flex min-w-0 flex-1 flex-col">
        {preview && (
          <div className="bg-blue/20 px-4 py-2 text-center text-[13px]">{t(lang, "previewBanner")}</div>
        )}
        <header className="flex items-center gap-2 px-3 py-3">
          <button type="button" onClick={() => setDrawer(true)} className="grid h-10 w-10 place-items-center rounded-full bg-panel lg:hidden" aria-label={t(lang, "menu")}>
            <Menu size={18} />
          </button>
          <div className="flex flex-1 flex-col items-center">
            <Mascot bot={bot} size={44} />
            <button type="button" onClick={() => void renameActive()} className="mt-1 rounded-full bg-panel px-3 py-0.5 text-[13px]">
              {bot.name}
            </button>
          </div>
          <button type="button" onClick={() => void renameActive()} className="grid h-10 w-10 place-items-center rounded-full bg-panel" aria-label="more">
            <MoreVertical size={18} />
          </button>
          <button type="button" onClick={() => void newChat()} className="grid h-10 w-10 place-items-center rounded-full bg-panel" aria-label={t(lang, "newChat")}>
            <SquarePen size={18} />
          </button>
        </header>
        <div className="px-4 text-center text-[13px] text-mute">{stamp}</div>
        <div ref={scroller} className="mx-auto flex w-full max-w-3xl flex-1 flex-col space-y-4 overflow-auto px-4 py-4">
          {messages.map((item) => (
            <MessageBubble key={item.id} item={item} />
          ))}
          {question && (
            <QuestionCard
              lang={lang}
              question={question}
              onClose={() => setQuestion(null)}
              onPick={(value) => {
                setQuestion(null);
                void send(value === t(lang, "other") ? t(lang, "other") : value);
              }}
            />
          )}
          {voiceNote && <p className="text-center text-[13px] text-mute">{voiceNote}</p>}
        </div>
        <Composer
          lang={lang}
          placeholder={messages.length ? t(lang, "composerAsk") : t(lang, "composer")}
          accent={bot.accent}
          disabled={busy}
          onSend={(text) => void send(text)}
          onAttach={(file) => void send(file.name, file)}
          onMic={() => dictate((text) => void send(text), lang, setVoiceNote)}
          onVoice={() => {
            if (preview) {
              setVoiceNote(t(lang, "voiceSoon"));
              return;
            }
            void askVoice().then((result) => {
              setVoiceNote(result.status < 400 && result.json?.value ? t(lang, "voiceSoon") : t(lang, "voiceFail"));
            });
          }}
        />
      </section>
    </div>
  );
}

function MessageBubble({ item }: { item: MessageRow }) {
  if (item.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-[20px] bg-raised px-4 py-2.5">{item.content}</div>
      </div>
    );
  }
  if (item.role === "system" || item.role === "tool") {
    return (
      <div className="flex items-center justify-center gap-2 text-[13px] text-mute">
        {item.role === "system" ? "✎" : "👽"}
        <span>{item.content}</span>
      </div>
    );
  }
  return <p className="max-w-[92%] whitespace-pre-wrap text-[17px] leading-7">{item.content}</p>;
}

function msg(
  id: string,
  chat_id: string,
  role: MessageRow["role"],
  kind: string,
  content: string,
): MessageRow {
  return { id, chat_id, role, kind, content, payload: {}, created_at: new Date().toISOString() };
}

async function fileToJpeg(file: File) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.7).split(",")[1] ?? "";
}

function dictate(onText: (text: string) => void, lang: "ru" | "en", setNote: (text: string) => void) {
  const Speech = (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeech }).webkitSpeechRecognition
    ?? (window as unknown as { SpeechRecognition?: new () => BrowserSpeech }).SpeechRecognition;
  if (!Speech) {
    setNote(t(lang, "listening"));
    return;
  }
  const rec = new Speech();
  rec.lang = lang === "en" ? "en-US" : "ru-RU";
  rec.onresult = (event) => {
    const text = event.results[0]?.[0]?.transcript;
    if (text) onText(text);
  };
  rec.start();
  setNote(t(lang, "listening"));
}

type BrowserSpeech = {
  lang: string;
  onresult: ((event: { results: { [index: number]: { [index: number]: { transcript: string } } } }) => void) | null;
  start: () => void;
};
