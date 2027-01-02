"use client";

import { Menu } from "lucide-react";
import { BackButton } from "@/components/back-button";
import { Sidebar } from "@/components/sidebar";
import { SourcesPanel, SourcesPill } from "@/components/sources-pill";
import { fsrs, generatorParameters, Rating, createEmptyCard } from "ts-fsrs";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { adaptPlan, buildPlan, parseModelJson, readModelPlan, zonedDate, type StudyLesson, type StudyPlan } from "@/lib/study";
import { botsFromSettings, deleteChat, deleteStudyGoal, listChats, loadSettings, updateChat } from "@/lib/data";
import { userTimezone } from "@/lib/routines";
import { readSources, type SourceRef } from "@/lib/sources";
import { createClient } from "@/lib/supabase/client";
import { t } from "@/lib/i18n";
import { useApp } from "@/lib/store";

const lang = "ru" as const;
const scheduler = fsrs(generatorParameters({ enable_fuzz: false }));

type Goal = {
  id: string;
  topic: string;
  level: string;
  deadline: string;
  minutes: number;
  plan: StudyPlan;
  progress: number;
};

async function askStudy(body: Record<string, unknown>) {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null) as { text?: string; sources?: unknown; error?: string; status?: number } | null;
  const credits = response.status === 403 || payload?.error === "credits" || payload?.status === 403;
  return { ok: response.ok, credits, text: payload?.text ?? "", sources: readSources(payload?.sources) };
}

export default function StudyPage() {
  const router = useRouter();
  const { setBots, setChats, setDrawer } = useApp();
  const [goal, setGoal] = useState<Goal | null>(null);
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("начальный");
  const [deadline, setDeadline] = useState("");
  const [minutes, setMinutes] = useState(30);
  const [tab, setTab] = useState<"chat" | "path">("chat");
  const [feedback, setFeedback] = useState("");
  const [done, setDone] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [openSources, setOpenSources] = useState<SourceRef[] | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const zone = userTimezone();

  useEffect(() => {
    const supabase = createClient();
    void supabase.from("study_goals").select("*").order("created_at", { ascending: false }).limit(1).maybeSingle().then(({ data }: { data: Goal | null }) => {
      if (data) setGoal(data as Goal);
    });
    void Promise.all([loadSettings(), listChats()]).then(([settings, chats]) => {
      setBots(botsFromSettings(settings));
      setChats(chats);
    });
  }, [setBots, setChats]);

  const lessons = useMemo(() => goal?.plan.modules.flatMap((module) => module.lessons) ?? [], [goal]);
  const today = zonedDate(zone);
  const todays = lessons.filter((lesson) => lesson.date <= today && !done.includes(lesson.id));

  async function savePlan(next: Goal) {
    const supabase = createClient();
    await supabase.from("study_goals").update({ plan: next.plan, progress: next.progress }).eq("id", next.id);
    setGoal(next);
  }

  async function enrichLesson(current: Goal, lesson: StudyLesson) {
    const materials = await askStudy({
      study: "materials",
      topic: current.topic,
      level: current.level,
      deadline: current.deadline,
      minutes: current.minutes,
      lesson: lesson.title,
      timezone: zone,
    });
    const practice = await askStudy({
      study: "practice",
      topic: current.topic,
      level: current.level,
      deadline: current.deadline,
      minutes: current.minutes,
      lesson: lesson.title,
      timezone: zone,
    });
    if (!materials.ok && !practice.ok) return;
    const parsedPractice = parseModelJson(practice.text) as { quiz?: StudyLesson["quiz"] } | null;
    const parsedMaterials = parseModelJson(materials.text) as { summary?: string; sources?: StudyLesson["sources"] } | null;
    const modules = current.plan.modules.map((module) => ({
      ...module,
      lessons: module.lessons.map((item) => item.id !== lesson.id ? item : {
        ...item,
        summary: parsedMaterials?.summary || item.summary,
        sources: materials.sources.length ? materials.sources.map((source) => ({ title: source.title, url: source.url })) : (parsedMaterials?.sources ?? item.sources),
        quiz: parsedPractice?.quiz?.length ? parsedPractice.quiz : item.quiz,
      }),
    }));
    await savePlan({ ...current, plan: { ...current.plan, modules, fallback: false, notice: "" } });
  }

  async function createGoal() {
    if (!topic.trim() || !deadline || busy) return;
    setBusy(true);
    const local = buildPlan(topic.trim(), level, deadline, minutes, zone);
    const modeled = await askStudy({ study: "plan", topic: topic.trim(), level, deadline, minutes, timezone: zone });
    const parsed = modeled.ok ? readModelPlan(parseModelJson(modeled.text), zone) : null;
    const plan: StudyPlan = parsed ?? {
      ...local,
      fallback: true,
      notice: modeled.credits ? `${t(lang, "creditsError")} ${t(lang, "studyFallback")}` : t(lang, "studyFallback"),
    };
    const supabase = createClient();
    const { data, error } = await supabase
      .from("study_goals")
      .insert({ topic: topic.trim(), level, deadline, minutes, plan, progress: 0 })
      .select("*")
      .single();
    setBusy(false);
    if (error || !data) return;
    const saved = data as Goal;
    setGoal(saved);
    const first = plan.modules[0]?.lessons[0];
    if (first) {
      const card = createEmptyCard(new Date());
      await supabase.from("study_cards").insert({
        goal_id: saved.id,
        prompt: first.quiz[0]?.question ?? first.title,
        answer: first.quiz[0]?.options[first.quiz[0].answer] ?? "",
        due: card.due.toISOString(),
        state: card,
      });
      if (parsed) void enrichLesson(saved, first);
    }
  }

  async function answer(lessonId: string, choice: number, correct: number, explain: string) {
    const ok = choice === correct;
    setFeedback(ok ? "Верно. " + explain : "Неверно. " + explain);
    if (!ok || !goal) return;
    const nextDone = [...done, lessonId];
    setDone(nextDone);
    const progress = Math.round((nextDone.length / Math.max(1, lessons.length)) * 100);
    const expected = lessons.filter((lesson) => lesson.date < today).length;
    const plan = nextDone.length < expected ? adaptPlan(goal.plan, nextDone.length, expected, zone) : goal.plan;
    await savePlan({ ...goal, progress, plan });
    const supabase = createClient();
    const cards = await supabase.from("study_cards").select("*").eq("goal_id", goal.id).lte("due", new Date().toISOString()).limit(1);
    const card = cards.data?.[0];
    if (card) {
      const scheduled = scheduler.next(card.state?.due ? card.state : createEmptyCard(new Date()), new Date(), Rating.Good);
      await supabase.from("study_cards").update({ due: scheduled.card.due.toISOString(), state: scheduled.card }).eq("id", card.id);
    }
  }

  const path = (
    <aside className="space-y-3" data-testid="study-path">
      <h2 className="text-[18px] font-semibold">{goal?.topic}</h2>
      <p className="text-[14px] text-mute">{goal?.plan.diagnostic}</p>
      <p className="text-[14px]">Прогресс: {goal?.progress ?? 0}%</p>
      {goal && (
        <button
          type="button"
          className="text-[13px] text-mute"
          data-testid="study-delete"
          onClick={() => {
            const previous = goal;
            setDeleteError("");
            setGoal(null);
            void deleteStudyGoal(previous.id).catch(() => {
              setGoal(previous);
              setDeleteError(t(lang, "deleteFail"));
            });
          }}
        >
          Удалить цель
        </button>
      )}
      {deleteError && <p className="text-[13px] text-[#ff7a6e]" data-testid="delete-error">{deleteError}</p>}
      {goal?.plan.modules.map((module) => (
        <div key={module.title}>
          <h3 className="text-[15px] font-medium">{module.title}</h3>
          <ul className="mt-2 space-y-2">
            {module.lessons.map((lesson) => (
              <li key={lesson.id} className="rounded-2xl bg-panel px-3 py-2 text-[14px]">
                <div>{lesson.title}</div>
                <div className="text-[12px] text-mute">{lesson.date} · {lesson.minutes} мин</div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </aside>
  );

  return (
    <div className="flex h-dvh overflow-hidden bg-ink text-text">
      <Sidebar
        onNewChat={() => router.push("/chat")}
        onPickBot={() => router.push("/chat")}
        onPickChat={(id) => router.push(`/chat?chat=${id}`)}
        onAddBot={() => router.push("/chat")}
        onRenameChat={(id, title) => {
          void updateChat(id, { title });
        }}
        onDeleteChat={(id) => {
          setDeleteError("");
          void deleteChat(id).then(() => listChats().then(setChats)).catch(() => setDeleteError(t(lang, "deleteFail")));
        }}
        onTogglePin={() => undefined}
        onDeleteBot={() => undefined}
      />
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 px-4 py-3 pt-[max(12px,var(--safe-top))]">
          <button type="button" onClick={() => setDrawer(true)} className="grid h-10 w-10 place-items-center rounded-full bg-panel lg:hidden" aria-label={t(lang, "menu")}>
            <Menu size={18} />
          </button>
          <BackButton fallback="/chat" />
          <h1 className="text-[22px] font-semibold">{t(lang, "study")}</h1>
        </header>
        {!goal ? (
          <div className="mx-auto w-full max-w-lg space-y-3 px-4">
            <input value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="Тема" className="h-12 w-full rounded-full bg-panel px-4 outline-none" data-testid="study-topic" />
            <select value={level} onChange={(event) => setLevel(event.target.value)} className="h-12 w-full rounded-full bg-panel px-4 outline-none" data-testid="study-level">
              <option value="начальный">Начальный</option>
              <option value="средний">Средний</option>
              <option value="уверенный">Уверенный</option>
            </select>
            <input type="date" value={deadline} onChange={(event) => setDeadline(event.target.value)} className="h-12 w-full rounded-full bg-panel px-4 outline-none" data-testid="study-deadline" />
            <input type="number" min={10} max={240} value={minutes} onChange={(event) => setMinutes(Number(event.target.value))} className="h-12 w-full rounded-full bg-panel px-4 outline-none" data-testid="study-minutes" />
            <button type="button" onClick={() => void createGoal()} className="h-12 w-full rounded-full bg-white text-black" data-testid="study-create">{busy ? "Составляем план…" : "Составить план"}</button>
          </div>
        ) : (
          <>
            <div className="mx-4 mb-3 grid grid-cols-2 rounded-full bg-panel p-1 lg:hidden">
              <button type="button" className={`rounded-full py-2 ${tab === "chat" ? "bg-white text-black" : ""}`} onClick={() => setTab("chat")}>Чат</button>
              <button type="button" data-testid="study-tab-path" className={`rounded-full py-2 ${tab === "path" ? "bg-white text-black" : ""}`} onClick={() => setTab("path")}>Путь</button>
            </div>
            <div className="grid min-h-0 flex-1 gap-4 overflow-hidden px-4 pb-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              <section className={`min-h-0 space-y-3 overflow-y-auto ${tab === "path" ? "hidden lg:block" : ""}`} data-testid="study-chat">
                {goal.plan.notice && <p className="rounded-[20px] bg-panel px-4 py-3 text-[14px]" data-testid="study-fallback">{goal.plan.notice}</p>}
                <p className="rounded-[20px] bg-panel px-4 py-3">{goal.plan.diagnostic}</p>
                {(todays.length ? todays : lessons.slice(0, 1)).map((lesson) => {
                  const sources = readSources(lesson.sources);
                  return (
                    <article key={lesson.id} className="rounded-[20px] bg-panel px-4 py-3">
                      <h2 className="font-medium">{lesson.title}</h2>
                      <p className="mt-2 text-[15px] leading-6">{lesson.summary}</p>
                      {sources.length > 0 && <div className="mt-2"><SourcesPill lang={lang} sources={sources} onOpen={() => setOpenSources(sources)} /></div>}
                      {lesson.quiz.map((item) => (
                        <div key={item.question} className="mt-3 rounded-2xl bg-raised p-3" data-testid="study-quiz">
                          <p>{item.question}</p>
                          <div className="mt-2 flex flex-col gap-2">
                            {item.options.map((option, index) => (
                              <button key={option} type="button" className="rounded-full bg-panel px-3 py-2 text-left" onClick={() => void answer(lesson.id, index, item.answer, item.explain)}>
                                {option}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </article>
                  );
                })}
                {feedback && <p data-testid="study-feedback">{feedback}</p>}
              </section>
              <div className={`min-h-0 overflow-y-auto ${tab === "chat" ? "hidden lg:block" : ""}`}>{path}</div>
            </div>
          </>
        )}
      </main>
      {openSources && <SourcesPanel lang={lang} sources={openSources} onClose={() => setOpenSources(null)} />}
    </div>
  );
}
