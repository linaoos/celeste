"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { YbotLogo } from "@/components/logo";
import { t, type Lang } from "@/lib/i18n";
import { signupErrorMessage, signupOutcome } from "@/lib/signup";
import { createClient } from "@/lib/supabase/client";
import { supabaseConfigured } from "@/lib/supabase/env";

type AuthMode = "in" | "up";

export function AuthForm({ mode }: { mode: AuthMode }) {
  const lang: Lang = "ru";
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit() {
    if (!email.trim() || !password) return;
    if (!supabaseConfigured()) {
      setError(t(lang, "missingConfig"));
      return;
    }
    setPending(true);
    setError("");
    const supabase = createClient();
    if (mode === "up") {
      const created = await fetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const payload: unknown = await created.json().catch(() => null);
      const outcome = signupOutcome(payload);
      const problem = signupErrorMessage(outcome);
      if (!created.ok || problem) {
        setPending(false);
        setError(problem === "exists" ? t(lang, "accountExists") : t(lang, "signupFailed"));
        return;
      }
    }
    const result = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setPending(false);
    if (result.error) {
      const message = result.error.message.toLowerCase();
      setError(message.includes("invalid") || message.includes("credential") ? t(lang, "badLogin") : t(lang, "authFailed"));
      return;
    }
    router.replace(mode === "up" ? "/onboarding" : "/chat");
    router.refresh();
  }

  return (
    <main className="mx-auto flex h-dvh w-full max-w-md flex-col overflow-auto bg-ink px-5 pb-[max(24px,var(--safe-bottom))] pt-[max(48px,var(--safe-top))] text-text">
      <div className="mb-6 flex justify-center"><YbotLogo size={56} /></div>
      <h1 className="text-center text-[28px] font-semibold leading-9">
        {mode === "in" ? t(lang, "signInTitle") : t(lang, "signUpTitle")}
      </h1>
      <label className="mt-10 text-[15px]">{t(lang, "email")}</label>
      <input
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        type="email"
        autoComplete="email"
        className="mt-2 h-12 rounded-full border border-white bg-transparent px-4 outline-none"
      />
      <label className="mt-4 text-[15px]">{t(lang, "password")}</label>
      <input
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        type="password"
        autoComplete={mode === "up" ? "new-password" : "current-password"}
        className="mt-2 h-12 rounded-full border border-white bg-transparent px-4 outline-none"
      />
      {error && <p className="mt-3 text-[14px] text-[#ff9f0a]">{error}</p>}
      <button
        type="button"
        disabled={pending}
        onClick={() => void submit()}
        className="mt-4 h-12 rounded-full bg-white text-[17px] font-medium text-black"
      >
        {mode === "up" ? t(lang, "signUp") : t(lang, "signIn")}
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
