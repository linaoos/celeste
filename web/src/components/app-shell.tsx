"use client";

import { Menu, MessageSquareQuote, MoreVertical, SquarePen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { z } from "zod";
import { BotSheet, botWithMascot } from "./bot-sheet";
import { Composer } from "./composer";
import { Mascot, type MascotMood } from "./mascot";
import { isVisibleMessage, Lightbox, MessageView } from "./message-view";
import { SourcesPanel } from "./sources-pill";
import { readSources, type SourceRef } from "@/lib/sources";
import { ApprovalCard } from "./approval-card";
import { WorkTrace, type WorkState, type WorkStep } from "./work-trace";
import { BackButton } from "./back-button";
import { QuestionCard } from "./question-card";
import { RoutineCard } from "./routine-card";
import { Sidebar } from "./sidebar";
import {
  addMessage,
  askCloudStream,
  askVoice,
  botsFromSettings,
  createChat,
  deleteChat,
  listChats,
  listMessages,
  loadSettings,
  saveBots,
  transcribeAudio,
  updateChat,
  updateMessage,
  uploadUserFile,
} from "@/lib/data";
import { chatTitleFrom, readAttachmentText } from "@/lib/files";
import { describeSchedule, markChatRead, resolveApproval, saveRoutine, userTimezone, type RoutineDraft } from "@/lib/routines";
import { t } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { mascotAccent, nextMascot, pendingQuestion, type Bot, type BotId, type MascotId, type MessageRow } from "@/lib/types";
import { blobToBase64, recordClip, VoiceSession, type VoicePhase } from "@/lib/voice";

type VoiceNote =
  | { kind: "idle" }
  | { kind: "listening" }
  | { kind: "unavailable" }
  | { kind: "denied" }
  | { kind: "timeout" }
  | { kind: "empty" }
  | { kind: "failed" };

const voiceTicketSchema = z.object({ value: z.string().min(8) });

export function AppShell({ preview = false }: { preview?: boolean }) {
  const router = useRouter();
  const secondaryChat = useSyncExternalStore(
    () => () => undefined,
    () => new URLSearchParams(window.location.search).has("chat"),
    () => false,
  );
  const state = useApp();
  const {
    lang, bots, activeBot, chats, messages, activeChat, question, busy,
    setLang, setBots, setActiveBot, setChats, setMessages, setActiveChat,
    setDrawer, setQuestion, setBusy, setPreview,
  } = state;
  const bot = bots.find((item) => item.id === activeBot) ?? bots[0];
  const scroller = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const partialRef = useRef("");
  const speechRef = useRef<BrowserSpeech | null>(null);
  const recordAbort = useRef<AbortController | null>(null);
  const voiceRef = useRef<VoiceSession | null>(null);
  const listenTimer = useRef(0);
  const [ready, setReady] = useState(preview);
  const [voiceNote, setVoiceNote] = useState<VoiceNote>({ kind: "idle" });
  const [voicePhase, setVoicePhase] = useState<VoicePhase>("idle");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [copyId, setCopyId] = useState<string | null>(null);
  const [quote, setQuote] = useState("");
  const [quoteAt, setQuoteAt] = useState<{ top: number; left: number } | null>(null);
  const [openSources, setOpenSources] = useState<SourceRef[] | null>(null);
  const [lightbox, setLightbox] = useState("");
  const [sheet, setSheet] = useState<"add" | "edit" | null>(null);
  const [status, setStatus] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [workState, setWorkState] = useState<WorkState>("thinking");
  const [liveSteps, setLiveSteps] = useState<WorkStep[]>([]);
  const notifyAt = useRef(0);
  const stepsRef = useRef<WorkStep[]>([]);
  const stamp = useSyncExternalStore(subscribeStamp, () => clientStamp(lang), () => "");

  useEffect(() => {
    setPreview(preview);
    if (preview) {
      seedPreview();
      return;
    }
    void boot();
    return () => {
      speechRef.current?.stop();
      recordAbort.current?.abort();
      voiceRef.current?.stop();
      window.clearTimeout(listenTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages, question, busy]);

  useEffect(() => {
    if (preview) return;
    const unread = chats.filter((chat) => (chat.unread_count ?? 0) > 0 && chat.id !== activeChat);
    if (!unread.length || !("Notification" in window) || Notification.permission !== "granted") return;
    if (Date.now() - notifyAt.current < 30000) return;
    notifyAt.current = Date.now();
    const chat = unread[0];
    void listMessages(chat.id).then((rows) => {
      const last = [...rows].reverse().find((item) => item.role === "assistant" && item.content.trim());
      const body = (last?.content ?? chat.title ?? "Ybot").replace(/\s+/g, " ").trim().slice(0, 100);
      const note = new Notification(chat.title || "Ybot", { body, tag: chat.id });
      note.onclick = () => window.focus();
    });
  }, [chats, activeChat, preview, lang]);

  useEffect(() => {
    function hideCopy(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-copy-root]")) return;
      setCopyId(null);
    }
    document.addEventListener("pointerdown", hideCopy);
    return () => document.removeEventListener("pointerdown", hideCopy);
  }, []);

  useEffect(() => {
    function placeQuote() {
      const selection = window.getSelection();
      const text = selection?.toString().trim() ?? "";
      if (!selection || selection.rangeCount === 0 || text.length < 2) {
        setQuoteAt(null);
        return;
      }
      const node = selection.anchorNode;
      const root = node instanceof Element ? node.closest("[data-quote-root]") : node?.parentElement?.closest("[data-quote-root]");
      if (!root) {
        setQuoteAt(null);
        return;
      }
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      setQuoteAt({
        top: Math.max(8, rect.top - 44),
        left: Math.min(window.innerWidth - 140, Math.max(8, rect.left)),
      });
    }
    document.addEventListener("selectionchange", placeQuote);
    return () => document.removeEventListener("selectionchange", placeQuote);
  }, []);

  useEffect(() => {
    if (preview || !activeChat || busy) return;
    const chatId = activeChat;
    const timer = window.setInterval(() => {
      void listChats().then(setChats);
      void listMessages(chatId).then((rows) => {
        setMessages((prev) => {
          if (prev.some((item) => item.kind === "stream")) return prev;
          if (rows.length === prev.length && rows.at(-1)?.id === prev.at(-1)?.id && rows.at(-1)?.content === prev.at(-1)?.content) return prev;
          return rows;
        });
      });
    }, 2000);
    return () => window.clearInterval(timer);
  }, [preview, activeChat, busy, setMessages, setChats]);

  async function boot() {
    const settings = await loadSettings();
    if (settings?.language === "en" || settings?.language === "ru") setLang(settings.language);
    const nextBots = botsFromSettings(settings);
    setBots(nextBots);
    setActiveBot(nextBots[0]?.id ?? "a");
    if (!settings || settings.onboarded !== true) {
      router.replace("/onboarding");
      return;
    }
    const rows = await listChats();
    setChats(rows);
    const requested = new URLSearchParams(window.location.search).get("chat");
    const current = rows.find((row) => row.id === requested) ?? rows.find((row) => row.bot_id === (nextBots[0]?.id ?? "a")) ?? rows[0];
    if (current) {
      setActiveChat(current.id);
      setActiveBot(current.bot_id);
      void markChatRead(current.id);
      const loaded = await listMessages(current.id);
      const currentBot = nextBots.find((item) => item.id === current.bot_id) ?? nextBots[0];
      const readyMessages = await ensureGreeting(current.id, currentBot?.name ?? (settings?.language === "en" ? "Celeste" : "Селеста"), loaded, settings?.language === "en" ? "en" : "ru");
      setMessages(readyMessages);
      setQuestion(pendingQuestion(readyMessages));
    } else {
      const first = nextBots[0];
      const chat = await createChat(first?.id ?? "a", t(settings?.language === "en" ? "en" : "ru", "newChat"));
      const hello = await addMessage({
        chat_id: chat.id,
        role: "assistant",
        kind: "text",
        content: t(settings?.language === "en" ? "en" : "ru", "greet", { name: first?.name ?? (settings?.language === "en" ? "Celeste" : "Селеста") }),
        payload: {},
      });
      setChats([chat]);
      setActiveChat(chat.id);
      setMessages([hello]);
    }
    setReady(true);
  }

  function seedPreview() {
    setBots([
      { id: "a", name: "Celeste", role: "Помощник", instruction: "Ты Celeste. Помощник.", accent: mascotAccent.celeste, mascot: "celeste", pinned: true },
      { id: "b", name: "Мира", role: "Поиск и исследования", instruction: "Ты Мира. Ищи и разбирай источники.", accent: mascotAccent.mira, mascot: "mira", pinned: true },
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
    ]);
    setQuestion({
      title: t("ru", "purposeAsk"),
      options: [t("ru", "mail"), t("ru", "calendar"), t("ru", "research"), t("ru", "other")],
      allowOther: true,
    });
    setReady(true);
  }

  function botById(id: BotId, list: Bot[] = bots) {
    return list.find((item) => item.id === id) ?? list[0];
  }

  async function openBot(id: BotId, list: Bot[] = bots) {
    setDrawer(false);
    setVoiceNote({ kind: "idle" });
    const current = botById(id, list);
    if (preview) {
      setActiveBot(id);
      setQuestion(null);
      setMessages([msg("g", "p", "assistant", "text", t(lang, "greet", { name: current.name }))]);
      return;
    }
    const existing = chats.find((chat) => chat.bot_id === id);
    if (existing) {
      const loaded = await listMessages(existing.id);
      const ready = await ensureGreeting(existing.id, current.name, loaded, lang);
      setActiveChat(existing.id);
      setActiveBot(id);
      setMessages(ready);
      setQuestion(pendingQuestion(ready));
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
    const chat = await createChat(id, t(lang, "newChat"));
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
    setQuestion(null);
  }

  async function send(text: string, files?: File[]) {
    if (busy) return;
    const attached = (files?.length ? files : pendingFiles).slice(0, 10);
    setPendingFiles([]);
    if (!text.trim() && attached.length === 0) return;
    setBusy(true);
    setQuestion(null);
    partialRef.current = "";
    setVoiceNote({ kind: "idle" });
    setStatus("");
    setWorkState("thinking");
    setLiveSteps([]);
    stepsRef.current = [];
    abortRef.current = new AbortController();
    try {
      const fileTexts = await Promise.all(attached.map(async (file) => {
        const body = await readAttachmentText(file).catch(() => "");
        return body ? `Файл ${file.name}:\n${body}` : "";
      }));
      const fileText = fileTexts.filter(Boolean).join("\n\n");
      if (preview) {
        const userId = crypto.randomUUID();
        const replyId = crypto.randomUUID();
        const payload: Record<string, unknown> = {};
        const images = await Promise.all(attached.filter((file) => file.type.startsWith("image/")).map((file) => fileToDataUrl(file)));
        if (images.length) {
          payload.images = images;
          payload.image = images[0];
        }
        if (attached[0]) payload.name = attached.map((file) => file.name).join(", ");
        setMessages((prev) => [...prev, { ...msg(userId, "p", "user", attached.length ? "file" : "text", text), payload }]);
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
      const title = chatTitleFrom(text, t(lang, "newChat"));
      if (!chatId) {
        const chat = await createChat(activeBot, t(lang, "newChat"));
        chatId = chat.id;
        setActiveChat(chatId);
        const hello = await addMessage({
          chat_id: chatId,
          role: "assistant",
          kind: "text",
          content: t(lang, "greet", { name: bot.name }),
          payload: {},
        });
        setMessages((prev) => (prev.length ? prev : [hello]));
      }
      if (chatId) {
        const chat = chats.find((item) => item.id === chatId);
        const generic = !chat || chat.title === bot.name || chat.title === t(lang, "newChat") || chat.title === "";
        const hasUser = messages.some((item) => item.role === "user");
        if (generic && !hasUser) {
          await updateChat(chatId, { title });
          setChats(chats.map((item) => (item.id === chatId ? { ...item, title } : item)));
        }
      }
      const payload: Record<string, unknown> = {};
      if (quote) payload.quote = quote;
      if (attached.length) {
        const storedFiles: Array<{ name: string; url: string; mime: string }> = [];
        const images: string[] = [];
        for (const file of attached) {
          try {
            const stored = await uploadUserFile(file);
            storedFiles.push({ name: file.name, url: stored.url, mime: file.type });
            if (file.type.startsWith("image/")) images.push(stored.url);
          } catch {
            if (file.type.startsWith("image/")) images.push(await fileToDataUrl(file));
            storedFiles.push({ name: file.name, url: "", mime: file.type });
          }
        }
        payload.files = storedFiles;
        payload.name = attached.map((file) => file.name).join(", ");
        payload.mime = attached[0]?.type ?? "";
        if (images.length) {
          payload.images = images;
          payload.image = images[0];
          payload.url = images[0];
        } else if (storedFiles[0]?.url) {
          payload.url = storedFiles[0].url;
        }
      }
      const user = await addMessage({
        chat_id: chatId,
        role: "user",
        kind: attached.length ? "file" : "text",
        content: text,
        payload,
      });
      setMessages((prev) => [...prev, user]);
      const quoted = quote ? `> ${quote}\n\n${text}` : text;
      const prompt = fileText ? `${quoted}\n\n${fileText}` : quoted;
      setQuote("");
      const mention = bots.find((item) => item.id !== bot.id && prompt.includes("@" + item.name));
      if (mention && chatId) {
        const card = await addMessage({
          chat_id: chatId,
          role: "assistant",
          kind: "handoff",
          content: prompt,
          payload: { from: bot.name, to: mention.name, task: prompt, status: "queued" },
        });
        setMessages((prev) => [...prev, card]);
        await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ handoff: true, bot_id: bot.id, to_name: mention.name, task: prompt, chat_id: chatId, depth: 0 }),
        });
        for (let attempt = 0; attempt < 8; attempt += 1) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
          const rows = await listMessages(chatId);
          setMessages(rows);
          if (rows.some((item) => item.kind === "handoff" && item.payload.status === "done")) break;
        }
        setChats(await listChats());
        return;
      }
      await runTurn(chatId, prompt, attached, abortRef.current.signal);
      setChats(await listChats());
    } catch (error) {
      const aborted = error instanceof DOMException && error.name === "AbortError";
      if (aborted && activeChat) {
        const partial = partialRef.current.trim();
        setMessages((prev) => prev.filter((item) => item.kind !== "stream"));
        if (partial) await push(activeChat, "assistant", partial);
        else await push(activeChat, "system", t(lang, "stopped"));
      } else if (!aborted) {
        setMessages((prev) => [...prev, msg(crypto.randomUUID(), activeChat ?? "x", "system", "text", t(lang, "chatError"))]);
      }
    } finally {
      setBusy(false);
      setStatus("");
    }
  }

  async function runTurn(chatId: string, text: string, files: File[], signal: AbortSignal) {
    const history = [...messages, { content: text, role: "user" as const, payload: {} }]
      .slice(-12)
      .map((item) => {
        const citedQuote = item.payload && "quote" in item.payload && typeof item.payload.quote === "string" ? item.payload.quote : "";
        const cited = item.role === "user" && citedQuote ? `> ${citedQuote}\n${item.content}` : item.content;
        return `${item.role}: ${cited}`;
      })
      .join("\n");
    const images = await Promise.all(files.filter((file) => file.type.startsWith("image/")).slice(0, 10).map((file) => fileToJpeg(file, files.filter((item) => item.type.startsWith("image/")).length)));
    const streamed = await askCloudStream({
      input: history,
      language: lang,
      colleague: bot.name,
      role: bot.role,
      instruction: bot.instruction,
      bot_id: bot.id,
      image: images[0] ?? "",
      images,
      protocol: 2,
      routines: true,
      timezone: userTimezone(),
      chat_id: chatId,
    }, signal, (partial) => {
      partialRef.current = partial;
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last?.role === "assistant" && last.kind === "stream") {
          return prev.map((item) => (item.id === last.id ? { ...item, content: partial } : item));
        }
        return [...prev.filter((item) => item.kind !== "stream"), msg(crypto.randomUUID(), chatId, "assistant", "stream", partial)];
      });
    }, (next) => {
      if (next === "drawing") {
        setWorkState("draw");
        setStatus(t(lang, "drawing"));
      } else if (next === "search") {
        setWorkState("search");
        setStatus(t(lang, "searching"));
      } else if (next === "read") {
        setWorkState("read");
        setStatus(t(lang, "readingPages"));
      } else if (next === "write") {
        setWorkState("write");
        setStatus(t(lang, "writing"));
      }
    }, (step) => {
      setLiveSteps((prev) => {
        const label = step.kind === "search" ? t(lang, "searching") : step.kind === "read" ? t(lang, "readingPages") : step.kind === "draw" ? t(lang, "drawing") : step.label;
        const next = { id: step.id, kind: step.kind, label, detail: step.detail, durationMs: step.durationMs };
        const index = prev.findIndex((item) => item.id === step.id);
        const updated = index === -1 ? [...prev, next] : prev.map((item, itemIndex) => itemIndex === index ? { ...item, ...next } : item);
        stepsRef.current = updated;
        return updated;
      });
    });
    setMessages((prev) => prev.filter((item) => item.kind !== "stream"));
    if (streamed.image) {
      const url = streamed.image.url || (streamed.image.b64 ? `data:${streamed.image.mime || "image/jpeg"};base64,${streamed.image.b64}` : "");
      if (!url) {
        await push(chatId, "system", t(lang, "chatError"));
        return;
      }
      const row = await addMessage({
        chat_id: chatId,
        role: "assistant",
        kind: "image",
        content: streamed.image.prompt || text,
        payload: { image: url, url, path: streamed.image.path || "", mime: streamed.image.mime || "image/jpeg" },
      });
      setMessages((prev) => [...prev, row]);
      return;
    }
    if (streamed.routine) {
      const draft: RoutineDraft = {
        name: streamed.routine.name,
        instruction: streamed.routine.instruction,
        schedule: streamed.routine.schedule,
        timezone: userTimezone(),
        scheduleLabel: streamed.routine.scheduleLabel || describeSchedule(streamed.routine.schedule, lang),
      };
      const row = await addMessage({
        chat_id: chatId,
        role: "assistant",
        kind: "routine",
        content: draft.name,
        payload: { ...draft, saved: false },
      });
      setMessages((prev) => [...prev.filter((item) => item.kind !== "stream"), row]);
      return;
    }
    if (streamed.question) {
      const options = streamed.question.options.includes(t(lang, "other"))
        ? streamed.question.options
        : [...streamed.question.options, t(lang, "other")];
      const row = await addMessage({
        chat_id: chatId,
        role: "assistant",
        kind: "question",
        content: streamed.question.title,
        payload: { options, allowOther: true, multi: streamed.question.multi === true },
      });
      setMessages((prev) => [...prev.filter((item) => item.kind !== "stream"), row]);
      setBusy(false);
      setQuestion({ title: streamed.question.title, options, allowOther: true, multi: streamed.question.multi === true });
      return;
    }
    if (streamed.status < 400 && streamed.text.trim()) {
      const sources = streamed.sources?.length ? streamed.sources : readSources(streamed.sources);
      const row = await addMessage({
        chat_id: chatId,
        role: "assistant",
        kind: "text",
        content: streamed.text.trim(),
        payload: {
          ...(sources.length ? { sources } : {}),
          ...(stepsRef.current.length ? { work: stepsRef.current } : {}),
        },
      });
      setMessages((prev) => [...prev.filter((item) => item.kind !== "stream"), row]);
      return;
    }
    await push(chatId, "system", streamed.error === "credits" || streamed.status === 403 ? t(lang, "creditsError") : t(lang, "chatError"));
  }

  async function push(chatId: string, role: MessageRow["role"], content: string, kind = "text") {
    if (!content.trim()) return;
    const row = await addMessage({ chat_id: chatId, role, kind, content, payload: {} });
    setMessages((prev) => [...prev.filter((item) => item.kind !== "stream"), row]);
  }

  async function saveBotEdit(next: { name: string; mascot: MascotId; accent: string; role: string; instruction: string }) {
    const updated = bots.map((item) => (item.id === bot.id ? { ...botWithMascot({ ...item, name: next.name, role: next.role, instruction: next.instruction }, next.mascot), accent: next.accent } : item));
    setBots(updated);
    setSheet(null);
    if (!preview) await saveBots(updated);
    const greeting = messages.find((item) => item.role === "assistant" && /^Привет! Я |^Hi! I'm /.test(item.content));
    if (greeting && activeChat) {
      const content = t(lang, "greet", { name: next.name });
      setMessages((prev) => prev.map((item) => (item.id === greeting.id ? { ...item, content } : item)));
      if (!preview) await updateMessage(greeting.id, content);
    }
  }

  async function addBot(next: { name: string; mascot: MascotId; accent: string; role: string; instruction: string }) {
    const created: Bot = {
      id: `bot-${crypto.randomUUID().slice(0, 8)}`,
      name: next.name,
      role: next.role,
      instruction: next.instruction,
      accent: next.accent || mascotAccent[next.mascot],
      mascot: next.mascot,
      pinned: true,
    };
    const list = [...bots, created];
    setBots(list);
    setSheet(null);
    if (!preview) await saveBots(list);
    await openBot(created.id, list);
  }

  async function togglePin(id: string) {
    const updated = bots.map((item) => (item.id === id ? { ...item, pinned: !item.pinned } : item));
    setBots(updated);
    if (!preview) await saveBots(updated);
  }

  async function removeBot(id: string) {
    if (bots.length < 2) return;
    const previous = bots;
    const updated = bots.filter((item) => item.id !== id);
    setDeleteError("");
    setBots(updated);
    if (!preview) {
      try {
        await saveBots(updated);
      } catch {
        setBots(previous);
        setDeleteError(t(lang, "deleteFail"));
        return;
      }
    }
    if (activeBot === id) await openBot(updated[0].id, updated);
  }

  function stopDictation() {
    window.clearTimeout(listenTimer.current);
    speechRef.current?.stop();
    recordAbort.current?.abort();
  }

  function startDictation() {
    if (voiceNote.kind === "listening") {
      stopDictation();
      return;
    }
    setVoiceNote({ kind: "listening" });
    listenTimer.current = window.setTimeout(() => {
      stopDictation();
      setVoiceNote({ kind: "timeout" });
    }, 12000);

    const Speech = window.webkitSpeechRecognition ?? window.SpeechRecognition;
    if (Speech) {
      const rec = new Speech();
      speechRef.current = rec;
      rec.lang = lang === "en" ? "en-US" : "ru-RU";
      rec.onresult = (event) => {
        const text = event.results[0]?.[0]?.transcript?.trim();
        window.clearTimeout(listenTimer.current);
        setVoiceNote({ kind: "idle" });
        if (text) void send(text);
        else setVoiceNote({ kind: "empty" });
      };
      rec.onerror = (event) => {
        window.clearTimeout(listenTimer.current);
        const code = event?.error ?? "";
        if (code === "not-allowed" || code === "service-not-allowed") setVoiceNote({ kind: "denied" });
        else if (code === "aborted") setVoiceNote({ kind: "idle" });
        else if (code === "no-speech") setVoiceNote({ kind: "timeout" });
        else setVoiceNote({ kind: "failed" });
      };
      rec.onend = () => {
        setVoiceNote((current) => (current.kind === "listening" ? { kind: "idle" } : current));
      };
      try {
        rec.start();
      } catch {
        setVoiceNote({ kind: "failed" });
      }
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      window.clearTimeout(listenTimer.current);
      setVoiceNote({ kind: "unavailable" });
      return;
    }
    const abort = new AbortController();
    recordAbort.current = abort;
    void recordClip(12000, abort.signal)
      .then(async (blob) => {
        window.clearTimeout(listenTimer.current);
        if (blob.size < 32) {
          setVoiceNote({ kind: "empty" });
          return;
        }
        const audio = await blobToBase64(blob);
        const result = await transcribeAudio(audio, blob.type || "audio/webm", lang);
        if (result.text) {
          setVoiceNote({ kind: "idle" });
          void send(result.text);
        } else {
          setVoiceNote({ kind: "empty" });
        }
      })
      .catch((error: unknown) => {
        window.clearTimeout(listenTimer.current);
        const denied = error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError");
        setVoiceNote({ kind: denied ? "denied" : "failed" });
      });
  }

  async function startVoice() {
    setVoiceNote({ kind: "idle" });
    if (voicePhase !== "idle" && voicePhase !== "failed") {
      voiceRef.current?.stop();
      voiceRef.current = null;
      setVoicePhase("idle");
      return;
    }
    if (preview) {
      setVoicePhase("listening");
      return;
    }
    setVoicePhase("connecting");
    try {
      const ticket = await askVoice(lang);
      const parsed = voiceTicketSchema.safeParse(ticket.json);
      if (ticket.status >= 400 || !parsed.success) {
        setVoicePhase("failed");
        return;
      }
      const session = new VoiceSession({
        onPhase: setVoicePhase,
        onUserText: (text) => {
          if (!activeChat) return;
          void addMessage({ chat_id: activeChat, role: "user", kind: "text", content: text, payload: {} }).then((row) => {
            setMessages((prev) => [...prev, row]);
          });
        },
        onAssistantText: (text) => {
          if (!activeChat) return;
          void addMessage({ chat_id: activeChat, role: "assistant", kind: "text", content: text, payload: {} }).then((row) => {
            setMessages((prev) => [...prev, row]);
          });
        },
      });
      voiceRef.current = session;
      const instructions = lang === "en"
        ? `You are ${bot.name}, a voice assistant in Ybot. Reply briefly in English only.`
        : `Ты ${bot.name}, голосовой помощник в Ybot. Отвечай коротко и только по-русски.`;
      await session.start(parsed.data.value, instructions);
    } catch (error) {
      const denied = error instanceof DOMException && error.name === "NotAllowedError";
      setVoicePhase("failed");
      setVoiceNote({ kind: denied ? "denied" : "failed" });
    }
  }

  const mood: MascotMood = voicePhase === "listening" || voiceNote.kind === "listening"
    ? "listening"
    : busy || voicePhase === "speaking" || voicePhase === "connecting"
      ? "thinking"
      : "idle";
  const streaming = messages.some((item) => item.kind === "stream");
  const visible = messages.filter(isVisibleMessage);

  if (!ready) {
    return <div className="grid h-dvh place-items-center bg-ink text-mute">{t(lang, "thinking")}</div>;
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-ink text-text">
      <Sidebar
        onNewChat={() => void newChat()}
        onPickBot={(id) => void openBot(id)}
        onAddBot={() => {
          setDrawer(false);
          setSheet("add");
        }}
        onRenameChat={(id, title) => {
          setChats(chats.map((item) => (item.id === id ? { ...item, title } : item)));
          if (!preview) void updateChat(id, { title });
        }}
        onDeleteChat={(id) => {
          const previousChats = chats;
          const previousActive = activeChat;
          const previousMessages = messages;
          setDeleteError("");
          setChats(chats.filter((item) => item.id !== id));
          if (activeChat === id) {
            setActiveChat(null);
            setMessages([]);
          }
          if (preview) return;
          void deleteChat(id).catch(() => {
            setChats(previousChats);
            setActiveChat(previousActive);
            setMessages(previousMessages);
            setDeleteError(t(lang, "deleteFail"));
          });
        }}
        onPickChat={(id) => {
          const chat = chats.find((item) => item.id === id);
          if (!chat) return;
          setActiveChat(id);
          setActiveBot(chat.bot_id);
          setDrawer(false);
          if (!preview) {
            void markChatRead(id);
            setChats(chats.map((item) => (item.id === id ? { ...item, unread_count: 0 } : item)));
            void listMessages(id).then((rows) => {
              setMessages(rows);
              setQuestion(pendingQuestion(rows));
            });
          }
        }}
        onTogglePin={(id) => void togglePin(id)}
        onDeleteBot={(id) => void removeBot(id)}
      />
      <section className="flex min-h-0 min-w-0 flex-1 flex-col pt-[var(--safe-top)]">
        {preview && (
          <div className="bg-blue/20 px-4 py-2 text-center text-[13px]">{t(lang, "previewBanner")}</div>
        )}
        <header className="flex items-center gap-2 px-3 py-3">
          {secondaryChat ? (
            <BackButton fallback="/automations" />
          ) : (
            <button type="button" onClick={() => setDrawer(true)} className="grid h-10 w-10 place-items-center rounded-full bg-panel lg:hidden" aria-label={t(lang, "menu")}>
              <Menu size={18} />
            </button>
          )}
          <div className="flex flex-1 justify-center">
            <button
              type="button"
              onClick={() => setSheet("edit")}
              className="flex items-center gap-2 rounded-full bg-panel px-2 py-1"
              data-testid="bot-pill"
              style={{ boxShadow: `inset 0 0 0 1px ${bot.accent}` }}
            >
              <Mascot bot={bot} size={28} mood={mood} />
              <span className="pr-1 text-[14px] font-medium">{bot.name}</span>
            </button>
          </div>
          <button type="button" onClick={() => setSheet("edit")} className="grid h-10 w-10 place-items-center rounded-full bg-panel" aria-label="more">
            <MoreVertical size={18} />
          </button>
          <button type="button" onClick={() => void newChat()} className="grid h-10 w-10 place-items-center rounded-full bg-panel" aria-label={t(lang, "newChat")}>
            <SquarePen size={18} />
          </button>
        </header>
        <div className="px-4 text-center text-[13px] text-mute" data-testid="chat-stamp">{stamp}</div>
        {deleteError && <p className="px-4 text-center text-[13px] text-[#ff7a6e]" data-testid="delete-error">{deleteError}</p>}
        <div ref={scroller} className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col space-y-4 overflow-auto px-4 py-4 pb-28">
          {visible.filter((item) => !(question && item.kind === "question" && item.content === question.title)).map((item) => (
            item.kind === "approval" ? (
              <ApprovalCard
                key={item.id}
                lang={lang}
                text={item.content}
                resolved={item.payload.approval_status === "approved" || item.payload.approval_status === "rejected" ? item.payload.approval_status : null}
                onResolve={(approved) => {
                  const runId = typeof item.payload.routine_run_id === "string" ? item.payload.routine_run_id : "";
                  if (!runId) return;
                  void resolveApproval(runId, approved)
                    .then(() => updateMessage(item.id, item.content, { ...item.payload, approval_status: approved ? "approved" : "rejected" }))
                    .then(() => listMessages(item.chat_id).then(setMessages));
                }}
              />
            ) : item.kind === "handoff" ? (
              <div key={item.id} className="max-w-[92%] rounded-[18px] bg-panel px-4 py-3" data-testid="handoff-card">
                <p className="text-[13px] text-mute">Передано: {String(item.payload.from || bot.name)} → {String(item.payload.to || "")}</p>
                <p className="mt-1 text-[15px] leading-6">{item.content}</p>
              </div>
            ) : item.kind === "routine" && item.payload.saved !== true ? (
              <RoutineCard
                key={item.id}
                lang={lang}
                draft={{
                  name: String(item.payload.name || item.content),
                  instruction: String(item.payload.instruction || ""),
                  schedule: String(item.payload.schedule || ""),
                  timezone: String(item.payload.timezone || userTimezone()),
                  scheduleLabel: String(item.payload.scheduleLabel || ""),
                }}
                onDismiss={() => void updateMessage(item.id, item.content, { ...item.payload, saved: true })}
                onSave={(draft) => {
                  void saveRoutine(draft, activeBot).then(async () => {
                    await updateMessage(item.id, t(lang, "routineSaved"), { ...item.payload, ...draft, saved: true });
                    setMessages(await listMessages(item.chat_id));
                  });
                }}
              />
            ) : (
            <div key={item.id} className="space-y-2">
              <MessageView
                lang={lang}
                item={item}
                copyOpen={copyId === item.id}
                onCopyToggle={() => setCopyId((current) => (current === item.id ? null : item.id))}
                onImage={setLightbox}
                onSources={setOpenSources}
                accent={bot.accent}
              />
              {item.role === "assistant" && Array.isArray(item.payload.work) && item.payload.work.length > 0 && (
                <WorkTrace lang={lang} accent={bot.accent} state="done" label={t(lang, "workTrace")} steps={item.payload.work as WorkStep[]} compact />
              )}
            </div>
            )
          ))}
          {(busy || streaming) && (
            <WorkTrace
              lang={lang}
              accent={bot.accent}
              state={workState}
              label={status || t(lang, "thinking")}
              steps={liveSteps}
            />
          )}
          {question && (
            <QuestionCard
              key={question.title}
              lang={lang}
              question={question}
              accent={bot.accent}
              onClose={() => setQuestion(null)}
              onPick={(value) => {
                setQuestion(null);
                void send(value);
              }}
            />
          )}
          {voiceNote.kind !== "idle" && <p className="text-center text-[13px] text-mute">{voiceNoteText(voiceNote, lang)}</p>}
        </div>
        {voicePhase !== "idle" && (
          <div className="mx-auto mb-2 flex w-[min(100%-24px,42rem)] items-center gap-3 rounded-[22px] bg-panel px-4 py-3" data-testid="voice-panel">
            <Mascot bot={bot} size={44} mood={voicePhase === "speaking" ? "thinking" : "listening"} />
            <div className="min-w-0 flex-1 text-[14px]">
              {voicePhase === "speaking" ? t(lang, "speaking") : voicePhase === "failed" ? t(lang, "voiceFail") : t(lang, "listening")}
            </div>
            <button type="button" onClick={() => void startVoice()} className="rounded-full bg-white px-3 py-1.5 text-[13px] text-black">
              {t(lang, "endVoice")}
            </button>
          </div>
        )}
        <Composer
          lang={lang}
          placeholder={t(lang, "composerAsk", { name: bot.name })}
          accent={bot.accent}
          disabled={busy}
          busy={busy}
          listening={voiceNote.kind === "listening"}
          pendingFiles={pendingFiles}
          quote={quote}
          onClearQuote={() => setQuote("")}
          onSend={(text, files) => void send(text, files)}
          onAttach={(files) => setPendingFiles((current) => [...current, ...files].slice(0, 10))}
          onRemoveFile={(index) => setPendingFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}
          onPreviewFile={(file) => {
            if (!file.type.startsWith("image/")) return;
            void fileToDataUrl(file).then(setLightbox);
          }}
          onInteract={() => setVoiceNote({ kind: "idle" })}
          onMic={() => startDictation()}
          onStop={() => abortRef.current?.abort()}
          onVoice={() => void startVoice()}
        />
      </section>
      {quoteAt && (
        <button
          type="button"
          data-testid="quote-selection"
          className="fixed z-30 flex items-center gap-1 rounded-full bg-raised px-3 py-2 text-[13px] shadow-[var(--shadow-sheet)]"
          style={{ top: quoteAt.top, left: quoteAt.left }}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            const text = window.getSelection()?.toString().trim() ?? "";
            if (text) setQuote(text.slice(0, 500));
            setQuoteAt(null);
            window.getSelection()?.removeAllRanges();
          }}
        >
          <MessageSquareQuote size={16} />
          {t(lang, "quote")}
        </button>
      )}
      {openSources && <SourcesPanel lang={lang} sources={openSources} onClose={() => setOpenSources(null)} />}
      {lightbox && <Lightbox src={lightbox} onClose={() => setLightbox("")} downloadLabel={t(lang, "download")} closeLabel={t(lang, "close")} />}
      {sheet === "add" && (
        <BotSheet
          lang={lang}
          title={t(lang, "addBot")}
          initialName=""
          initialMascot={nextMascot(bots.map((item) => item.mascot))}
          initialAccent={mascotAccent[nextMascot(bots.map((item) => item.mascot))]}
          allowEmptyName
          onClose={() => setSheet(null)}
          onSave={(next) => void addBot(next)}
        />
      )}
      {sheet === "edit" && (
        <BotSheet
          lang={lang}
          title={t(lang, "botSettings")}
          initialName={bot.name}
          initialMascot={bot.mascot}
          initialAccent={bot.accent}
          initialRole={bot.role}
          initialInstruction={bot.instruction}
          onClose={() => setSheet(null)}
          onMemory={() => {
            setSheet(null);
            router.push(`/memory?bot=${encodeURIComponent(bot.id)}`);
          }}
          onSave={(next) => void saveBotEdit(next)}
        />
      )}
    </div>
  );
}

let cachedStamp = "";

function subscribeStamp() {
  return () => undefined;
}

function clientStamp(lang: "ru" | "en") {
  if (!cachedStamp) {
    const now = new Date();
    cachedStamp = `${t(lang, "today")} ${now.toLocaleTimeString(lang === "en" ? "en-US" : "ru-RU", { hour: "numeric", minute: "2-digit" })}`;
  }
  return cachedStamp;
}

async function ensureGreeting(
  chatId: string,
  name: string,
  rows: MessageRow[],
  lang: "ru" | "en",
) {
  if (rows.some((row) => row.role === "assistant" && row.content.trim())) return rows;
  const hello = await addMessage({
    chat_id: chatId,
    role: "assistant",
    kind: "text",
    content: t(lang, "greet", { name }),
    payload: {},
  });
  return [hello, ...rows];
}

function voiceNoteText(note: VoiceNote, lang: "ru" | "en") {
  switch (note.kind) {
    case "idle":
      return "";
    case "listening":
      return t(lang, "listening");
    case "unavailable":
      return t(lang, "micUnavailable");
    case "denied":
      return t(lang, "micDenied");
    case "timeout":
      return t(lang, "micTimeout");
    case "empty":
      return t(lang, "micEmpty");
    case "failed":
      return t(lang, "dictationFail");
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

async function fileToJpeg(file: File, count = 1) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const maxSide = count > 4 ? 640 : count > 1 ? 768 : 1024;
  const longest = Math.max(bitmap.width, bitmap.height, 1);
  const scale = longest < 32 ? 32 / longest : Math.min(1, maxSide / longest);
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  let quality = count > 4 ? 0.55 : 0.7;
  let data = canvas.toDataURL("image/jpeg", quality).split(",")[1] ?? "";
  while (data.length > 360000 && quality > 0.4) {
    quality -= 0.1;
    data = canvas.toDataURL("image/jpeg", quality).split(",")[1] ?? "";
  }
  return data;
}

async function fileToDataUrl(file: File) {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

type BrowserSpeech = {
  lang: string;
  onresult: ((event: { results: { [index: number]: { [index: number]: { transcript: string } } } }) => void) | null;
  onerror: ((event?: { error?: string }) => void) | null;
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
