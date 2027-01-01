"use client";

import { Menu, MoreVertical, SquarePen } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { BotSheet, botWithMascot } from "./bot-sheet";
import { Composer } from "./composer";
import { Mascot, type MascotMood } from "./mascot";
import { ArtifactPanel, Lightbox, MessageView } from "./message-view";
import { QuestionCard } from "./question-card";
import { Sidebar } from "./sidebar";
import {
  addMessage,
  askCloud,
  askCloudStream,
  askVoice,
  botsFromSettings,
  createChat,
  deleteChat,
  deleteMessages,
  listChats,
  listMessages,
  loadSettings,
  saveBots,
  updateChat,
  updateMessage,
} from "@/lib/data";
import { t } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { mascotAccent, nextMascot, type Bot, type BotId, type MascotId, type MessageRow } from "@/lib/types";
import { createClient } from "@/lib/supabase/client";

const toolReplySchema = z.object({
  name: z.string().optional(),
  text: z.string().optional(),
  b64: z.string().optional(),
  mime: z.string().optional(),
  value: z.string().optional(),
  args: z.record(z.string(), z.unknown()).optional(),
});

type VoiceNote =
  | { kind: "idle" }
  | { kind: "listening" }
  | { kind: "unavailable" }
  | { kind: "ready" }
  | { kind: "failed" };

export function AppShell({ preview = false }: { preview?: boolean }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const state = useApp();
  const {
    lang, bots, activeBot, chats, messages, activeChat, question, busy,
    setLang, setBots, setActiveBot, setChats, setMessages, setActiveChat,
    setDrawer, setQuestion, setBusy, setPreview,
  } = state;
  const bot = bots.find((item) => item.id === activeBot) ?? bots[0];
  const scroller = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const speechRef = useRef<BrowserSpeech | null>(null);
  const [voiceNote, setVoiceNote] = useState<VoiceNote>({ kind: "idle" });
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [lightbox, setLightbox] = useState("");
  const [artifact, setArtifact] = useState("");
  const [sheet, setSheet] = useState<"add" | "edit" | null>(null);

  useEffect(() => {
    setPreview(preview);
    if (preview) {
      seedPreview();
      return;
    }
    void boot();
    const speech = speechRef;
    return () => speech.current?.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages, question, busy]);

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
      { id: "a", name: "Celeste", role: "Помощник", accent: mascotAccent.celeste, mascot: "celeste", pinned: true },
      { id: "b", name: "Мира", role: "Поиск и исследования", accent: mascotAccent.mira, mascot: "mira", pinned: true },
    ]);
    setActiveBot("b");
    setChats([
      { id: "p1", bot_id: "a", title: "Утренний план", pinned: true, updated_at: new Date().toISOString() },
      { id: "p2", bot_id: "b", title: "Разбор почты", pinned: false, updated_at: new Date().toISOString() },
    ]);
    setActiveChat("p2");
    setMessages([
      msg("m1", "p2", "assistant", "text", t("ru", "greet", { name: "Мира" })),
      msg("m2", "p2", "user", "text", "Покажи короткий пример анимации"),
      msg(
        "m3",
        "p2",
        "assistant",
        "text",
        "Вот маленький пример:\n\n```html\n<!doctype html><html><body style=\"margin:0;background:#0b0d12;display:grid;place-items:center;height:100vh\"><div style=\"width:80px;height:80px;border-radius:24px;background:#3aa0ff;animation:p 1.2s infinite alternate\"></div><style>@keyframes p{to{transform:scale(1.2) rotate(12deg)}}</style></body></html>\n```",
      ),
    ]);
    setQuestion({
      title: t("ru", "purposeAsk"),
      options: [t("ru", "mail"), t("ru", "calendar"), t("ru", "research"), t("ru", "shopping"), t("ru", "code"), t("ru", "other")],
      allowOther: true,
    });
  }

  function botById(id: BotId, list: Bot[] = bots) {
    return list.find((item) => item.id === id) ?? list[0];
  }

  async function openBot(id: BotId, list: Bot[] = bots) {
    setActiveBot(id);
    setDrawer(false);
    setVoiceNote({ kind: "idle" });
    const current = botById(id, list);
    if (preview) {
      setQuestion(null);
      setMessages([msg("g", "p", "assistant", "text", t(lang, "greet", { name: current.name }))]);
      return;
    }
    const existing = chats.find((chat) => chat.bot_id === id);
    if (existing) {
      setActiveChat(existing.id);
      setMessages(await listMessages(existing.id));
    } else {
      await newChat(id, list);
    }
  }

  async function newChat(id: BotId = activeBot, list: Bot[] = bots) {
    setDrawer(false);
    setQuestion(null);
    setVoiceNote({ kind: "idle" });
    const name = botById(id, list).name;
    if (preview) {
      setActiveBot(id);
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
    const attached = file ?? pendingFile ?? undefined;
    setPendingFile(null);
    setBusy(true);
    setQuestion(null);
    setVoiceNote({ kind: "idle" });
    abortRef.current = new AbortController();
    try {
      if (preview) {
        const userId = crypto.randomUUID();
        const replyId = crypto.randomUUID();
        const payload: Record<string, unknown> = {};
        if (attached?.type.startsWith("image/")) payload.image = await fileToDataUrl(attached);
        if (attached) payload.name = attached.name;
        setMessages((prev) => [...prev, { ...msg(userId, "p", "user", attached ? "file" : "text", text), payload }]);
        const full = t(lang, "previewReply");
        setMessages((prev) => [...prev, msg(replyId, "p", "assistant", "text", "")]);
        for (let i = 1; i <= full.length; i += 3) {
          if (abortRef.current?.signal.aborted) break;
          const slice = full.slice(0, i);
          setMessages((prev) => prev.map((item) => (item.id === replyId ? { ...item, content: slice } : item)));
          await new Promise((resolve) => setTimeout(resolve, 12));
        }
        return;
      }
      let chatId = activeChat;
      if (!chatId) {
        const chat = await createChat(activeBot, text.slice(0, 48));
        chatId = chat.id;
        setActiveChat(chatId);
      }
      const payload: Record<string, unknown> = {};
      if (attached) {
        payload.name = attached.name;
        if (attached.type.startsWith("image/")) payload.image = await fileToDataUrl(attached);
      }
      const user = await addMessage({
        chat_id: chatId,
        role: "user",
        kind: attached ? "file" : "text",
        content: text,
        payload,
      });
      setMessages((prev) => [...prev, user]);
      await runTurn(chatId, text, attached, abortRef.current.signal);
      setChats(await listChats());
    } catch (error) {
      const aborted = error instanceof DOMException && error.name === "AbortError";
      if (!aborted) {
        setMessages((prev) => [...prev, msg(crypto.randomUUID(), activeChat ?? "x", "system", "text", t(lang, "chatError"))]);
      }
    } finally {
      setBusy(false);
    }
  }

  async function runTurn(chatId: string, text: string, file: File | undefined, signal: AbortSignal) {
    const history = [...messages, { content: text, role: "user" as const }]
      .slice(-12)
      .map((item) => `${item.role}: ${item.content}`)
      .join("\n");
    let image = "";
    if (file && file.type.startsWith("image/")) image = await fileToJpeg(file);
    const streamed = await askCloudStream({
      input: history,
      language: lang,
      colleague: bot.name,
      role: bot.role,
      image,
    }, signal, (partial) => {
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last?.role === "assistant" && last.kind === "stream") {
          return prev.map((item) => (item.id === last.id ? { ...item, content: partial } : item));
        }
        return [...prev.filter((item) => item.kind !== "stream" && (item.kind !== "status" || item.role !== "tool")), msg(crypto.randomUUID(), chatId, "assistant", "stream", partial)];
      });
    });
    if (streamed.status < 400 && streamed.text) {
      await push(chatId, "assistant", streamed.text);
      return;
    }
    if (streamed.status === 403) {
      await push(chatId, "system", t(lang, "ownerOnly"));
      return;
    }

    let input = history;
    for (let step = 0; step < 4; step++) {
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      const tool = await addMessage({ chat_id: chatId, role: "tool", kind: "status", content: t(lang, "thinking"), payload: {} });
      setMessages((prev) => [...prev, tool]);
      const { status, json } = await askCloud({
        input,
        language: lang,
        limit: 40,
        core: true,
        screen: false,
        colleague: bot.name,
        colleague_id: bot.id === "b" ? "b" : "a",
        role: bot.role,
        image,
      }, signal);
      image = "";
      if (status === 403) {
        await push(chatId, "system", t(lang, "ownerOnly"));
        return;
      }
      if (status >= 400) {
        await push(chatId, "system", t(lang, "chatError"));
        return;
      }
      const reply = toolReplySchema.safeParse(json);
      const name = reply.success ? reply.data.name ?? "" : "";
      const args = reply.success ? reply.data.args ?? {} : {};
      const argText = typeof args.text === "string" ? args.text : "";
      if (name === "speak" || (!name && argText)) {
        await push(chatId, "assistant", argText || (reply.success ? reply.data.text ?? "" : ""));
        return;
      }
      if (name === "show_card") {
        await push(chatId, "assistant", `${String(args.title ?? "")}\n${String(args.markdown ?? "")}`, "card");
        return;
      }
      if (name === "ask_user") {
        const questionText = typeof args.question === "string" ? args.question : t(lang, "purposeAsk");
        setQuestion({ title: questionText, options: [t(lang, "other")], allowOther: true });
        await push(chatId, "assistant", questionText);
        return;
      }
      if (name === "web_search") {
        const search = await askCloud({ search: typeof args.query === "string" ? args.query : text, language: lang }, signal);
        const searchReply = toolReplySchema.safeParse(search.json);
        const searchText = searchReply.success && typeof searchReply.data.args?.text === "string" ? searchReply.data.args.text : "";
        input = `${history}\nsearch: ${searchText}`;
        continue;
      }
      if (name === "remember" && typeof args.text === "string") {
        const supabase = createClient();
        await supabase.from("memories").insert({ content: args.text.slice(0, 300) });
        await push(chatId, "tool", args.text, "status");
        return;
      }
      if (name === "show_visual") {
        await push(chatId, "assistant", `${String(args.title ?? "")}\n${String(args.spec ?? "")}`, "card");
        return;
      }
      if (name === "generate_image") {
        const drawn = await askCloud({ draw: typeof args.prompt === "string" ? args.prompt : text, language: lang }, signal);
        const drawnReply = toolReplySchema.safeParse(drawn.json);
        if (drawnReply.success && drawnReply.data.b64) {
          const row = await addMessage({
            chat_id: chatId,
            role: "assistant",
            kind: "image",
            content: typeof args.prompt === "string" ? args.prompt : text,
            payload: { image: `data:${drawnReply.data.mime || "image/jpeg"};base64,${drawnReply.data.b64}` },
          });
          setMessages((prev) => [...prev.filter((item) => item.kind !== "stream" && (item.kind !== "status" || item.role !== "tool")), row]);
          return;
        }
      }
      await push(chatId, "system", t(lang, "phoneOnly"));
      return;
    }
  }

  async function push(chatId: string, role: MessageRow["role"], content: string, kind = "text") {
    const row = await addMessage({ chat_id: chatId, role, kind, content, payload: {} });
    setMessages((prev) => [...prev.filter((item) => item.kind !== "stream" && (item.kind !== "status" || item.role !== "tool")), row]);
  }

  async function saveBotEdit(next: { name: string; mascot: MascotId }) {
    const updated = bots.map((item) => (item.id === bot.id ? botWithMascot({ ...item, name: next.name }, next.mascot) : item));
    setBots(updated);
    setSheet(null);
    if (!preview) await saveBots(updated);
  }

  async function addBot(next: { name: string; mascot: MascotId }) {
    const created: Bot = {
      id: `bot-${crypto.randomUUID().slice(0, 8)}`,
      name: next.name,
      role: "Помощник",
      accent: mascotAccent[next.mascot],
      mascot: next.mascot,
      pinned: true,
    };
    const list = [...bots, created];
    setBots(list);
    setSheet(null);
    if (!preview) await saveBots(list);
    await openBot(created.id, list);
  }

  async function editUser(item: MessageRow) {
    if (busy) {
      abortRef.current?.abort();
      setBusy(false);
    }
    const next = window.prompt(t(lang, "edit"), item.content)?.trim();
    if (!next) return;
    const index = messages.findIndex((row) => row.id === item.id);
    const tail = messages.slice(index);
    if (preview) {
      setMessages(messages.slice(0, index));
      await send(next);
      return;
    }
    await updateMessage(item.id, next);
    await deleteMessages(tail.slice(1).map((row) => row.id));
    setMessages(messages.slice(0, index).concat({ ...item, content: next }));
    setBusy(true);
    abortRef.current = new AbortController();
    try {
      await runTurn(item.chat_id, next, undefined, abortRef.current.signal);
    } finally {
      setBusy(false);
    }
  }

  async function regenerate(item: MessageRow) {
    if (busy) {
      abortRef.current?.abort();
      setBusy(false);
    }
    const index = messages.findIndex((row) => row.id === item.id);
    const previousUser = [...messages.slice(0, index)].reverse().find((row) => row.role === "user");
    if (!previousUser) return;
    const tail = messages.slice(index);
    if (preview) {
      setMessages(messages.slice(0, index));
      await send(previousUser.content);
      return;
    }
    await deleteMessages(tail.map((row) => row.id));
    setMessages(messages.slice(0, index));
    setBusy(true);
    abortRef.current = new AbortController();
    try {
      await runTurn(item.chat_id, previousUser.content, undefined, abortRef.current.signal);
    } finally {
      setBusy(false);
    }
  }

  const stamp = useMemo(() => {
    const now = new Date();
    return `${t(lang, "today")} ${now.toLocaleTimeString(lang === "en" ? "en-US" : "ru-RU", { hour: "numeric", minute: "2-digit" })}`;
  }, [lang]);

  const mood: MascotMood = voiceNote.kind === "listening" ? "listening" : busy ? "thinking" : "idle";
  const streaming = messages.some((item) => item.kind === "stream");

  return (
    <div className="flex h-dvh overflow-hidden bg-ink text-text">
      <Sidebar
        onNewChat={() => void newChat()}
        onPickBot={(id) => void openBot(id)}
        onAddBot={() => {
          setDrawer(false);
          setSheet("add");
        }}
        onRenameChat={(id) => {
          const chat = chats.find((item) => item.id === id);
          const title = window.prompt(t(lang, "renameChat"), chat?.title ?? "")?.trim();
          if (!title) return;
          setChats(chats.map((item) => (item.id === id ? { ...item, title } : item)));
          if (!preview) void updateChat(id, { title });
        }}
        onDeleteChat={(id) => {
          setChats(chats.filter((item) => item.id !== id));
          if (activeChat === id) {
            setActiveChat(null);
            setMessages([]);
          }
          if (!preview) void deleteChat(id);
        }}
        onPickChat={(id) => {
          const chat = chats.find((item) => item.id === id);
          if (!chat) return;
          setActiveChat(id);
          setActiveBot(chat.bot_id);
          setDrawer(false);
          if (!preview) void listMessages(id).then(setMessages);
        }}
      />
      <section className="flex min-h-0 min-w-0 flex-1 flex-col pt-[var(--safe-top)]">
        {preview && (
          <div className="bg-blue/20 px-4 py-2 text-center text-[13px]">{t(lang, "previewBanner")}</div>
        )}
        <header className="flex items-center gap-2 px-3 py-3">
          <button type="button" onClick={() => setDrawer(true)} className="grid h-10 w-10 place-items-center rounded-full bg-panel lg:hidden" aria-label={t(lang, "menu")}>
            <Menu size={18} />
          </button>
          <div className="flex flex-1 flex-col items-center">
            <Mascot bot={bot} size={52} mood={mood} />
            <button type="button" onClick={() => setSheet("edit")} className="mt-1 rounded-full bg-panel px-3 py-0.5 text-[13px]">
              {bot.name}
            </button>
          </div>
          <button type="button" onClick={() => setSheet("edit")} className="grid h-10 w-10 place-items-center rounded-full bg-panel" aria-label="more">
            <MoreVertical size={18} />
          </button>
          <button type="button" onClick={() => void newChat()} className="grid h-10 w-10 place-items-center rounded-full bg-panel" aria-label={t(lang, "newChat")}>
            <SquarePen size={18} />
          </button>
        </header>
        <div className="px-4 text-center text-[13px] text-mute">{stamp}</div>
        <div ref={scroller} className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col space-y-4 overflow-auto px-4 py-4">
          {messages.map((item) => (
            <MessageView
              key={item.id}
              lang={lang}
              item={item}
              onEdit={(row) => void editUser(row)}
              onRegenerate={(row) => void regenerate(row)}
              onPreview={setArtifact}
              onImage={setLightbox}
            />
          ))}
          {busy && !streaming && (
            <div className="flex items-center gap-1.5 px-1" aria-label={t(lang, "thinking")}>
              {[0, 1, 2].map((index) => (
                <motion.span
                  key={index}
                  className="h-2 w-2 rounded-full bg-mute"
                  animate={reduce ? undefined : { opacity: [0.3, 1, 0.3], y: [0, -2, 0] }}
                  transition={{ duration: 0.9, repeat: Infinity, delay: index * 0.12 }}
                />
              ))}
            </div>
          )}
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
          {voiceNote.kind !== "idle" && <p className="text-center text-[13px] text-mute">{voiceNoteText(voiceNote, lang)}</p>}
        </div>
        <Composer
          lang={lang}
          placeholder={t(lang, "composerAsk", { name: bot.name })}
          accent={bot.accent}
          disabled={busy}
          busy={busy}
          pendingFile={pendingFile}
          onSend={(text, file) => void send(text, file)}
          onAttach={(file) => setPendingFile(file)}
          onMic={() => startDictation({
            lang,
            onText: (text) => {
              setVoiceNote({ kind: "idle" });
              void send(text);
            },
            onState: setVoiceNote,
            speechRef,
          })}
          onStop={() => abortRef.current?.abort()}
          onVoice={() => {
            if (preview) {
              setVoiceNote({ kind: "ready" });
              return;
            }
            void askVoice().then((result) => {
              const parsed = toolReplySchema.safeParse(result.json);
              setVoiceNote(result.status < 400 && parsed.success && parsed.data.value ? { kind: "ready" } : { kind: "failed" });
            });
          }}
        />
      </section>
      {lightbox && <Lightbox src={lightbox} onClose={() => setLightbox("")} />}
      {artifact && <ArtifactPanel lang={lang} code={artifact} onClose={() => setArtifact("")} />}
      {sheet === "add" && (
        <BotSheet
          lang={lang}
          title={t(lang, "addBot")}
          initialName="Нова"
          initialMascot={nextMascot(bots.map((item) => item.mascot))}
          onClose={() => setSheet(null)}
          onSave={(next) => void addBot(next)}
        />
      )}
      {sheet === "edit" && (
        <BotSheet
          lang={lang}
          title={t(lang, "nameAsk")}
          initialName={bot.name}
          initialMascot={bot.mascot}
          onClose={() => setSheet(null)}
          onSave={(next) => void saveBotEdit(next)}
        />
      )}
    </div>
  );
}

function voiceNoteText(note: VoiceNote, lang: "ru" | "en") {
  switch (note.kind) {
    case "idle":
      return "";
    case "listening":
      return t(lang, "listening");
    case "unavailable":
      return t(lang, "micUnavailable");
    case "ready":
      return t(lang, "voiceSoon");
    case "failed":
      return t(lang, "voiceFail");
    default: {
      const exhaustive: never = note;
      return exhaustive;
    }
  }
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

async function fileToDataUrl(file: File) {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function startDictation({
  lang,
  onText,
  onState,
  speechRef,
}: {
  lang: "ru" | "en";
  onText: (text: string) => void;
  onState: (note: VoiceNote) => void;
  speechRef: { current: BrowserSpeech | null };
}) {
  const Speech = window.webkitSpeechRecognition ?? window.SpeechRecognition;
  if (!Speech) {
    onState({ kind: "unavailable" });
    return;
  }
  speechRef.current?.stop();
  const rec = new Speech();
  speechRef.current = rec;
  rec.lang = lang === "en" ? "en-US" : "ru-RU";
  rec.onresult = (event) => {
    const text = event.results[0]?.[0]?.transcript;
    if (text) onText(text);
  };
  rec.onerror = () => onState({ kind: "idle" });
  rec.onend = () => onState({ kind: "idle" });
  rec.start();
  onState({ kind: "listening" });
}

type BrowserSpeech = {
  lang: string;
  onresult: ((event: { results: { [index: number]: { [index: number]: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

declare global {
  interface Window {
    webkitSpeechRecognition?: new () => BrowserSpeech;
    SpeechRecognition?: new () => BrowserSpeech;
  }
}
