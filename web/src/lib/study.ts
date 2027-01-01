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
};

export const plannerPrompt =
  "Составь план назад от дедлайна. Сначала предпосылки, потом практика. Нагрузка каждого дня не больше минут пользователя. Не ставь больше уроков, чем помещается.";

export const materialPrompt =
  "Найди 2-3 качественных источника, проверь что страница открывается и относится к теме, коротко перескажи и укажи ссылки.";

export const practicePrompt =
  "После темы дай вопросы разной сложности. Для ошибки объясни, почему ответ неверный и какой верный.";

function addDays(start: Date, days: number) {
  const next = new Date(start);
  next.setDate(next.getDate() + days);
  return next.toISOString().slice(0, 10);
}

export function buildPlan(topic: string, level: string, deadline: string, minutes: number): StudyPlan {
  const today = new Date();
  const end = new Date(deadline + "T00:00:00");
  const days = Math.max(1, Math.ceil((end.getTime() - today.getTime()) / 86400000));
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
      date: addDays(today, day),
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

export function adaptPlan(plan: StudyPlan, done: number, expected: number): StudyPlan {
  if (done >= expected) return plan;
  const lessons = plan.modules.flatMap((module) => module.lessons);
  const shifted = lessons.map((lesson, index) => ({
    ...lesson,
    date: index < done ? lesson.date : addDays(new Date(), index - done),
  }));
  return {
    diagnostic: plan.diagnostic + " План сдвинут: часть уроков перенесена ближе.",
    modules: [
      { title: "Основа", lessons: shifted.slice(0, Math.ceil(shifted.length / 2)) },
      { title: "Практика и повтор", lessons: shifted.slice(Math.ceil(shifted.length / 2)) },
    ],
  };
}
