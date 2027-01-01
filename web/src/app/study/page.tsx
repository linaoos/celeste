"use client";

import { BackButton } from "@/components/back-button";
import { fsrs, generatorParameters, Rating, createEmptyCard } from "ts-fsrs";
import { useEffect, useMemo, useState } from "react";
import { adaptPlan, buildPlan, type StudyPlan } from "@/lib/study";
import { createClient } from "@/lib/supabase/client";
import { t } from "@/lib/i18n";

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

export default function StudyPage() {
  const [goal, setGoal] = useState<Goal | null>(null);
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("начальный");
  const [deadline, setDeadline] = useState("");
  const [minutes, setMinutes] = useState(30);
  const [tab, setTab] = useState<"chat" | "path">("chat");
  const [feedback, setFeedback] = useState("");
  const [done, setDone] = useState<string[]>([]);

  useEffect(() => {
    const supabase = createClient();
    void supabase
      .from("study_goals")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setGoal(data as Goal);
      });
  }, []);

  const lessons = useMemo(() => goal?.plan.modules.flatMap((module) => module.lessons) ?? [], [goal]);
  const today = new Date().toISOString().slice(0, 10);
  const todays = lessons.filter((lesson) => lesson.date <= today && !done.includes(lesson.id));

  async function createGoal() {
    if (!topic.trim() || !deadline) return;
    const plan = buildPlan(topic.trim(), level, deadline, minutes);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("study_goals")
      .insert({ topic: topic.trim(), level, deadline, minutes, plan, progress: 0 })
      .select("*")
      .single();
    if (error || !data) return;
    setGoal(data as Goal);
    const first = plan.modules[0]?.lessons[0];
    if (first) {
      const card = createEmptyCard(new Date());
      await supabase.from("study_cards").insert({
        goal_id: data.id,
        prompt: first.quiz[0].question,
        answer: first.quiz[0].options[first.quiz[0].answer],
        due: card.due.toISOString(),
        state: card,
      });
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
    const plan = nextDone.length < expected ? adaptPlan(goal.plan, nextDone.length, expected) : goal.plan;
    const supabase = createClient();
    await supabase.from("study_goals").update({ progress, plan }).eq("id", goal.id);
    setGoal({ ...goal, progress, plan });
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
    <main className="flex h-dvh flex-col bg-ink text-text">
      <header className="flex items-center gap-3 px-4 py-3 pt-[max(12px,var(--safe-top))]">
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
          <button type="button" onClick={() => void createGoal()} className="h-12 w-full rounded-full bg-white text-black" data-testid="study-create">Составить план</button>
        </div>
      ) : (
        <>
          <div className="mx-4 mb-3 grid grid-cols-2 rounded-full bg-panel p-1 lg:hidden">
            <button type="button" className={`rounded-full py-2 ${tab === "chat" ? "bg-white text-black" : ""}`} onClick={() => setTab("chat")}>Чат</button>
            <button type="button" data-testid="study-tab-path" className={`rounded-full py-2 ${tab === "path" ? "bg-white text-black" : ""}`} onClick={() => setTab("path")}>Путь</button>
          </div>
          <div className="grid min-h-0 flex-1 gap-4 overflow-hidden px-4 pb-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <section className={`min-h-0 space-y-3 overflow-y-auto ${tab === "path" ? "hidden lg:block" : ""}`} data-testid="study-chat">
              <p className="rounded-[20px] bg-panel px-4 py-3">{goal.plan.diagnostic}</p>
              {(todays.length ? todays : lessons.slice(0, 1)).map((lesson) => (
                <article key={lesson.id} className="rounded-[20px] bg-panel px-4 py-3">
                  <h2 className="font-medium">{lesson.title}</h2>
                  <p className="mt-2 text-[15px] leading-6">{lesson.summary}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {lesson.sources.map((source) => (
                      <a key={source.url} href={source.url} className="rounded-full bg-raised px-3 py-1 text-[13px]" target="_blank" rel="noreferrer">{source.title}</a>
                    ))}
                  </div>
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
              ))}
              {feedback && <p data-testid="study-feedback">{feedback}</p>}
            </section>
            <div className={`min-h-0 overflow-y-auto ${tab === "chat" ? "hidden lg:block" : ""}`}>{path}</div>
          </div>
        </>
      )}
    </main>
  );
}
