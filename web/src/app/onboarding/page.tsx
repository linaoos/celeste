"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Mascot } from "@/components/mascot";
import { QuestionCard } from "@/components/question-card";
import { Composer } from "@/components/composer";
import { saveBots } from "@/lib/data";
import { t } from "@/lib/i18n";
import { defaultBots, mascotAccent, type Bot } from "@/lib/types";

export default function OnboardingPage() {
  const lang = "ru" as const;
  const router = useRouter();
  const [bots, setBots] = useState<Bot[]>(defaultBots());
  const [step, setStep] = useState(0);
  const bot = bots[step < 2 ? 0 : 1] ?? bots[0];

  const question = useMemo(() => {
    if (step === 0) {
      return { title: t(lang, "nameAsk"), options: ["Celeste", "Ари", "Киви", t(lang, "other")], allowOther: true };
    }
    if (step === 1) {
      return {
        title: t(lang, "purposeAsk"),
        options: [t(lang, "mail"), t(lang, "calendar"), t(lang, "research"), t(lang, "shopping"), t(lang, "code"), t(lang, "other")],
        allowOther: true,
      };
    }
    if (step === 2) {
      return { title: t(lang, "secondNameAsk"), options: ["Мира", "Нова", "Вега", t(lang, "other")], allowOther: true };
    }
    return {
      title: t(lang, "secondRoleAsk"),
      options: [t(lang, "mail"), t(lang, "calendar"), t(lang, "research"), t(lang, "code"), t(lang, "other")],
      allowOther: true,
    };
  }, [step]);

  async function finish(nextBots: Bot[]) {
    const preview = window.location.pathname.startsWith("/preview");
    if (!preview) await saveBots(nextBots, { onboarded: true });
    router.replace(preview ? "/preview" : "/chat");
  }

  function withSecond(list: Bot[]) {
    if (list.length >= 2) return list;
    return [...list, { id: "b", name: "Мира", role: "Помощник", accent: mascotAccent.mira, mascot: "mira" as const, pinned: true }];
  }

  async function answer(value: string) {
    const other = value === t(lang, "other");
    if (other) return;
    const next = bots.map((item) => ({ ...item }));
    if (step === 0) next[0].name = value;
    if (step === 1) next[0].role = value;
    const ready = step === 1 ? withSecond(next) : next;
    if (step === 2 && ready[1]) ready[1].name = value;
    if (step === 3 && ready[1]) ready[1].role = value;
    setBots(ready);
    if (step === 3) await finish(ready);
    else setStep(step + 1);
  }

  return (
    <main className="flex h-dvh flex-col bg-ink px-4 pb-[max(8px,var(--safe-bottom))] pt-[max(12px,var(--safe-top))]">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => setStep(Math.max(0, step - 1))} className="grid h-10 w-10 place-items-center rounded-full bg-panel">
          ‹
        </button>
        <button type="button" onClick={() => void finish(bots)} className="text-mute">
          {t(lang, "skip")}
        </button>
      </div>
      <div className="mt-4 flex flex-col items-center">
        <Mascot bot={bot} size={72} />
        <div className="mt-2 rounded-full bg-panel px-3 py-1 text-[13px]">{bot.name}</div>
      </div>
      <p className="mt-8 text-[22px] leading-8">
        {step === 0 ? t(lang, "firstGreet", { name: bot.name }) : t(lang, "greet", { name: bot.name })}
      </p>
      <div className="mt-5 min-h-0 flex-1 overflow-auto">
        <QuestionCard lang={lang} question={question} onPick={(value) => void answer(value)} />
      </div>
      {step === 0 && bots[0].name !== "Celeste" && (
        <p className="mt-4 text-[17px]">{t(lang, "niceToMeet", { name: bots[0].name })}</p>
      )}
      <div className="mt-auto">
        <Composer
          lang={lang}
          placeholder={t(lang, "composer")}
          accent={bot.accent}
          onSend={(text) => {
            const next = bots.map((item) => ({ ...item }));
            const ready = step === 1 ? withSecond(next) : next;
            if ((step === 0 || step === 2) && ready[step === 0 ? 0 : 1]) ready[step === 0 ? 0 : 1].name = text.slice(0, 24);
            if ((step === 1 || step === 3) && ready[step === 1 ? 0 : 1]) ready[step === 1 ? 0 : 1].role = text.slice(0, 40);
            setBots(ready);
            if (step === 3) void finish(ready);
            else setStep(step + 1);
          }}
          onAttach={() => undefined}
          onMic={() => undefined}
          onVoice={() => undefined}
        />
      </div>
    </main>
  );
}
