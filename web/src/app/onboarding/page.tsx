"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BackButton } from "@/components/back-button";
import { Mascot } from "@/components/mascot";
import { QuestionCard } from "@/components/question-card";
import { Composer } from "@/components/composer";
import { botsFromSettings, loadSettings, saveBots } from "@/lib/data";
import { t } from "@/lib/i18n";
import { defaultBots, mascotAccent, mascotLabel, type Bot } from "@/lib/types";

export default function OnboardingPage() {
  const lang = "ru" as const;
  const router = useRouter();
  const [bots, setBots] = useState<Bot[]>(defaultBots());
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const bot = bots[step < 2 ? 0 : 1] ?? bots[0];

  useEffect(() => {
    void Promise.resolve().then(() => {
      if (window.location.pathname.startsWith("/preview")) {
        setReady(true);
        return;
      }
      return loadSettings();
    }).then((settings) => {
      if (!settings && window.location.pathname.startsWith("/preview")) return;
      if (settings?.onboarded === true) {
        router.replace("/chat");
        return;
      }
      setBots(botsFromSettings(settings ?? null).map((item) => (
        item.mascot === "celeste" && item.name === "Celeste" ? { ...item, name: "Селеста" } : item
      )));
      setReady(true);
    });
  }, [router]);

  const shownName = step === 0 && (bot.name === "Celeste" || bot.name === "Селеста") ? mascotLabel[bot.mascot] : bot.name;

  const question = useMemo(() => {
    if (step === 0) {
      return { title: t(lang, "nameAsk"), options: ["Селеста", "Ари", "Киви", t(lang, "other")], allowOther: true };
    }
    if (step === 1) {
      return {
        title: t(lang, "purposeAsk"),
        options: [t(lang, "mail"), t(lang, "calendar"), t(lang, "research"), t(lang, "shopping"), t(lang, "code"), t(lang, "other")],
        allowOther: true,
        multi: true,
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
    window.location.assign(preview ? "/preview" : "/chat");
  }

  function withSecond(list: Bot[]) {
    if (list.length >= 2) return list;
    return [...list, { id: "b", name: "Мира", role: "Помощник", accent: mascotAccent.mira, mascot: "mira" as const, pinned: true }];
  }

  async function answer(value: string) {
    const next = bots.map((item) => ({ ...item }));
    if (step === 0) next[0].name = value.slice(0, 24);
    if (step === 1) next[0].role = value.slice(0, 40);
    const readyBots = step === 1 ? withSecond(next) : next;
    if (step === 2 && readyBots[1]) readyBots[1].name = value.slice(0, 24);
    if (step === 3 && readyBots[1]) readyBots[1].role = value.slice(0, 40);
    setBots(readyBots);
    if (step === 3) await finish(readyBots);
    else setStep(step + 1);
  }

  if (!ready) return <main className="grid h-dvh place-items-center bg-ink text-mute">{t(lang, "thinking")}</main>;

  return (
    <main className="flex h-dvh flex-col bg-ink px-4 pb-[max(8px,var(--safe-bottom))] pt-[max(12px,var(--safe-top))]">
      <div className="flex items-center justify-between">
        <BackButton fallback="/chat" onBack={() => setStep(Math.max(0, step - 1))} />
        <button type="button" onClick={() => void finish(bots)} className="text-mute">
          {t(lang, "skip")}
        </button>
      </div>
      <div className="mt-4 flex flex-col items-center">
        <Mascot bot={bot} size={72} />
        <div className="mt-2 rounded-full bg-panel px-3 py-1 text-[13px]" data-testid="onboarding-chip">{step === 0 ? shownName : bot.name}</div>
      </div>
      <p className="mt-8 max-w-[92%] rounded-[20px] bg-panel px-4 py-3 text-[17px] leading-7">
        {step === 0 ? t(lang, "firstGreet", { name: shownName }) : t(lang, "greet", { name: bot.name })}
      </p>
      <div className="mt-5 min-h-0 flex-1 overflow-auto">
        <QuestionCard key={step} lang={lang} question={question} accent={bot.accent} onPick={(value) => void answer(value)} />
      </div>
      {step === 0 && bots[0].name !== "Celeste" && bots[0].name !== "Селеста" && (
        <p className="mt-4 text-[17px]">{t(lang, "niceToMeet", { name: bots[0].name })}</p>
      )}
      <div className="mt-auto">
        <Composer
          key={step}
          lang={lang}
          placeholder={t(lang, "composer")}
          accent={bot.accent}
          onSend={(text) => void answer(text)}
          onAttach={() => undefined}
          onClearFile={() => undefined}
          onMic={() => undefined}
          onVoice={() => undefined}
        />
      </div>
    </main>
  );
}
