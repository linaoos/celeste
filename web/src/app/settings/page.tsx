"use client";

import { BackButton } from "@/components/back-button";
import { useEffect, useState } from "react";
import { t } from "@/lib/i18n";
import { deleteUserSecret, listUserSecrets, saveUserSecret, type UserSecretRow } from "@/lib/routines";

const lang = "ru" as const;

export default function SettingsPage() {
  const [secrets, setSecrets] = useState<UserSecretRow[]>([]);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [error, setError] = useState("");

  async function reload() {
    setSecrets(await listUserSecrets());
  }

  useEffect(() => {
    void listUserSecrets()
      .then(setSecrets)
      .catch(() => setError(t(lang, "keysLoadFail")));
  }, []);

  async function add() {
    setError("");
    try {
      await saveUserSecret(name.trim(), value);
      setName("");
      setValue("");
      await reload();
    } catch {
      setError(t(lang, "keysSaveFail"));
    }
  }

  return (
    <main className="h-dvh overflow-auto bg-ink px-4 py-5 pb-[max(20px,var(--safe-bottom))] pt-[max(16px,var(--safe-top))] text-text">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-5 flex items-center gap-3">
          <BackButton />
          <h1 className="text-[28px] font-semibold">{t(lang, "settings")}</h1>
        </div>
        <section className="mb-4 rounded-[22px] bg-panel p-4" data-testid="notify-section">
          <h2 className="text-[20px] font-semibold">{t(lang, "notifyTitle")}</h2>
          <p className="mt-1 text-[14px] text-mute">{t(lang, "notifyNote")}</p>
          <button
            type="button"
            data-testid="notify-enable"
            className="mt-3 rounded-full bg-white px-4 py-2 text-black"
            onClick={() => {
              if ("Notification" in window) void Notification.requestPermission();
              if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js");
            }}
          >
            {t(lang, "notifyEnable")}
          </button>
        </section>
        <section className="rounded-[22px] bg-panel p-4" data-testid="keys-section">
          <h2 className="text-[20px] font-semibold">{t(lang, "keys")}</h2>
          <p className="mt-1 text-[14px] text-mute">{t(lang, "keysNote")}</p>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t(lang, "keyName")}
            className="mt-3 w-full rounded-xl bg-raised px-3 py-2 outline-none"
            data-testid="key-name"
          />
          <input
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={t(lang, "keyValue")}
            type="password"
            className="mt-2 w-full rounded-xl bg-raised px-3 py-2 outline-none"
            data-testid="key-value"
          />
          <button type="button" onClick={() => void add()} className="mt-3 rounded-full bg-white px-4 py-2 text-black" data-testid="key-save">
            {t(lang, "add")}
          </button>
          {error && <p className="mt-2 text-[14px] text-[#ff7a6e]">{error}</p>}
          <div className="mt-4 space-y-2">
            {secrets.map((secret) => (
              <div key={secret.id} className="flex items-center justify-between rounded-2xl bg-raised px-3 py-2">
                <span>{secret.name}</span>
                <button type="button" onClick={() => void deleteUserSecret(secret.name).then(reload)} className="text-[13px] text-mute">
                  {t(lang, "confirm")}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
