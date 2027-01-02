export type StudyLesson = {
  id: string;
  title: string;
  date: string;
  minutes: number;
  summary: string;
  sources: Array<{ title: string; url: string }>;
  quiz: Array<{ question: string; options: string[]; answer: number; explain: string }>;
};

export type StudyPlan = {
  diagnostic: string;
  modules: Array<{ title: string; lessons: StudyLesson[] }>;
  fallback?: boolean;
  notice?: string;
};

export function parseModelJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    return null;
  }
}

export function zonedDate(timeZone: string, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function readModelPlan(value: unknown, timeZone = "UTC"): StudyPlan | null {
  if (!value || typeof value !== "object") return null;
  const plan = value as StudyPlan;
  if (typeof plan.diagnostic !== "string" || !Array.isArray(plan.modules) || plan.modules.length === 0) return null;
  const modules = plan.modules.map((module, moduleIndex) => ({
    title: typeof module?.title === "string" ? module.title : `Модуль ${moduleIndex + 1}`,
    lessons: Array.isArray(module?.lessons) ? module.lessons.filter((lesson) => lesson && typeof lesson.title === "string").map((lesson, lessonIndex) => ({
      id: typeof lesson.id === "string" ? lesson.id : `lesson-${moduleIndex + 1}-${lessonIndex + 1}`,
      title: lesson.title,
      date: typeof lesson.date === "string" ? lesson.date : zonedDate(timeZone),
      minutes: typeof lesson.minutes === "number" ? lesson.minutes : 30,
      summary: typeof lesson.summary === "string" ? lesson.summary : lesson.title,
      sources: Array.isArray(lesson.sources) ? lesson.sources.filter((source) => source && typeof source.url === "string") : [],
      quiz: Array.isArray(lesson.quiz) ? lesson.quiz.filter((item) => item && typeof item.question === "string" && Array.isArray(item.options)) : [],
    })) : [],
  })).filter((module) => module.lessons.length > 0);
  if (!modules.length) return null;
  return { diagnostic: plan.diagnostic, modules };
}

export const plannerPrompt =
  "Составь план назад от дедлайна. Сначала предпосылки, потом практика. Нагрузка каждого дня не больше минут пользователя. Не ставь больше уроков, чем помещается.";

export const materialPrompt =
  "Найди 2-3 качественных источника, проверь что страница открывается и относится к теме, коротко перескажи и укажи ссылки.";

export const practicePrompt =
  "После темы дай вопросы разной сложности. Для ошибки объясни, почему ответ неверный и какой верный.";

function addDays(start: string, days: number) {
  const [year, month, day] = start.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function daysUntil(from: string, to: string) {
  const start = Date.parse(from + "T00:00:00Z");
  const end = Date.parse(to + "T00:00:00Z");
  return Math.max(1, Math.round((end - start) / 86400000));
}

export function buildPlan(topic: string, level: string, deadline: string, minutes: number, timeZone = "UTC", now = new Date()): StudyPlan {
  const todayDate = zonedDate(timeZone, now);
  const days = daysUntil(todayDate, deadline);
  const lessonMinutes = Math.max(10, Math.min(minutes, 40));
  const lessonsPerDay = Math.max(1, Math.floor(minutes / lessonMinutes));
  const total = Math.min(days * lessonsPerDay, 18);
  const titles = [
    `Что уже нужно знать для «${topic}»`,
    `Базовые понятия: ${topic}`,
    `Разбор примера по теме «${topic}»`,
    `Типичные ошибки в «${topic}»`,
    `Практика: ${topic}`,
    `Повторение перед сроком`,
  ];
  const lessons: StudyLesson[] = Array.from({ length: total }, (_, index) => {
    const day = Math.floor(index / lessonsPerDay);
    const title = titles[index % titles.length];
    return {
      id: `lesson-${index + 1}`,
      title,
      date: addDays(todayDate, day),
      minutes: lessonMinutes,
      summary: `${level}: ${title}. Урок рассчитан на ${lessonMinutes} минут и ведёт к цели «${topic}» к ${deadline}.`,
      sources: [
        { title: "Wikipedia", url: "https://ru.wikipedia.org/wiki/" + encodeURIComponent(topic) },
        { title: "Khan Academy", url: "https://www.khanacademy.org/search?page_search_query=" + encodeURIComponent(topic) },
      ],
      quiz: [
        {
          question: `Что важнее всего в уроке «${title}»?`,
          options: ["Понять основу и проверить себя", "Пропустить практику", "Выучить только определение"],
          answer: 0,
          explain: "Сначала основа, затем короткая проверка. Без проверки пробел остаётся незаметным.",
        },
        {
          question: `Как понять, что тема «${topic}» усвоена?`,
          options: ["Могу объяснить своими словами и решить задачу", "Прочитал один раз", "Отложил на потом"],
          answer: 0,
          explain: "Усвоение видно по объяснению и решению, а не по факту чтения.",
        },
      ],
    };
  });
  return {
    diagnostic: `Уровень «${level}». До ${deadline} есть ${days} дн. План держит нагрузку около ${minutes} минут в день.`,
    modules: [
      { title: "Основа", lessons: lessons.slice(0, Math.ceil(lessons.length / 2)) },
      { title: "Практика и повтор", lessons: lessons.slice(Math.ceil(lessons.length / 2)) },
    ],
  };
}

export function adaptPlan(plan: StudyPlan, done: number, expected: number, timeZone = "UTC", now = new Date()): StudyPlan {
  if (done >= expected) return plan;
  const todayDate = zonedDate(timeZone, now);
  const lessons = plan.modules.flatMap((module) => module.lessons);
  const shifted = lessons.map((lesson, index) => ({
    ...lesson,
    date: index < done ? lesson.date : addDays(todayDate, index - done),
  }));
  return {
    diagnostic: plan.diagnostic + " План сдвинут: часть уроков перенесена ближе.",
    modules: [
      { title: "Основа", lessons: shifted.slice(0, Math.ceil(shifted.length / 2)) },
      { title: "Практика и повтор", lessons: shifted.slice(Math.ceil(shifted.length / 2)) },
    ],
  };
}
