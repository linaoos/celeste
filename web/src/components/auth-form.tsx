"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { supabaseConfigured } from "@/lib/supabase/env";

export function AuthForm({ mode }: { mode: "in" | "up" }) {
  const lang: Lang = "ru";
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [step, setStep] = useState<"email" | "password">("email");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit() {
    if (step === "email") {
      if (email.trim()) setStep("password");
      return;
    }
    if (!supabaseConfigured()) {
      setError(t(lang, "missingConfig"));
      return;
    }
    setPending(true);
    setError("");
    const supabase = createClient();
    const result =
      mode === "up"
        ? await supabase.auth.signUp({ email: email.trim(), password })
        : await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setPending(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    if (mode === "up" && !result.data.session) {
      setError(t(lang, "confirmEmail"));
      return;
    }
    router.replace("/chat");
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-ink px-5 pt-16 text-text">
      <h1 className="text-center text-[28px] font-semibold leading-9">
        {mode === "in" ? t(lang, "signInTitle") : (
          <>
            {t(lang, "signUpTitle").split(" ").slice(0, 1).join(" ")}
            <br />
            {t(lang, "signUpTitle").split(" ").slice(1).join(" ")}
          </>
        )}
      </h1>
      <label className="mt-10 text-[15px]">{t(lang, "email")}</label>
      <input
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        type="email"
        autoComplete="email"
        className="mt-2 h-12 rounded-full border border-white px-4 outline-none"
      />
      {step === "password" && (
        <>
          <label className="mt-4 text-[15px]">{t(lang, "password")}</label>
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            autoComplete={mode === "up" ? "new-password" : "current-password"}
            className="mt-2 h-12 rounded-full border border-white px-4 outline-none"
          />
        </>
      )}
      {error && <p className="mt-3 text-[14px] text-[#ff9f0a]">{error}</p>}
      <button
        type="button"
        disabled={pending}
        onClick={() => void submit()}
        className="mt-4 h-12 rounded-full bg-white text-[17px] font-medium text-black"
      >
        {step === "email" ? t(lang, "next") : mode === "up" ? t(lang, "signUp") : t(lang, "signIn")}
      </button>
      <Link
        href="/"
        className="mt-3 flex h-12 items-center justify-center rounded-full border border-white/70 text-[17px]"
      >
        {t(lang, "back")}
      </Link>
      <p className="mt-5 text-center text-[15px]">
        {mode === "in" ? (
          <Link href="/sign-up">{t(lang, "noAccount")}</Link>
        ) : (
          <Link href="/sign-in">{t(lang, "hasAccount")}</Link>
        )}
      </p>
      {mode === "up" && (
        <p className="mt-4 text-center text-[12px] leading-5 text-mute">{t(lang, "signUpLegal")}</p>
      )}
    </main>
  );
}
