"use client";

import { BackButton } from "@/components/back-button";
import { useEffect, useState } from "react";
import { t } from "@/lib/i18n";
import { deleteUserSecret, listUserSecrets, saveUserSecret, type UserSecretRow } from "@/lib/routines";
import { botsFromSettings, loadSettings } from "@/lib/data";
import { createClient } from "@/lib/supabase/client";
import type { Bot } from "@/lib/types";

const lang = "ru" as const;

export default function SettingsPage() {
  const [secrets, setSecrets] = useState<UserSecretRow[]>([]);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [bots, setBots] = useState<Bot[]>([]);
  const [botId, setBotId] = useState("a");
  const [telegramToken, setTelegramToken] = useState("");
  const [deliver, setDeliver] = useState(true);
  const [connection, setConnection] = useState<{ status: string; external_name: string | null; last_error: string | null } | null>(null);

  async function reload() {
    setSecrets(await listUserSecrets());
  }

  useEffect(() => {
    void listUserSecrets()
      .then(setSecrets)
      .catch(() => setError(t(lang, "keysLoadFail")));
    void loadSettings().then((settings) => {
      const list = botsFromSettings(settings);
      setBots(list);
      setBotId(list[0]?.id ?? "a");
    });
    const supabase = createClient();
    void supabase
      .from("connections")
      .select("status, external_name, last_error, bot_id, deliver_routines")
      .eq("provider", "telegram")
      .maybeSingle()
      .then(({ data }: { data: { status: string; external_name: string | null; last_error: string | null; bot_id: string | null; deliver_routines: boolean } | null }) => {
        if (!data) return;
        setConnection(data);
        if (typeof data.bot_id === "string") setBotId(data.bot_id);
        setDeliver(data.deliver_routines !== false);
      });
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
        <section className="mb-4 rounded-[22px] bg-panel p-4" data-testid="connections-section">
          <h2 className="text-[20px] font-semibold">{t(lang, "connections")}</h2>
          <p className="mt-1 text-[14px] text-mute">{t(lang, "connectionsNote")}</p>
          <div className="mt-3 rounded-2xl bg-raised p-3">
            <div className="flex items-center justify-between">
              <span>Telegram</span>
              <span className="text-[13px] text-mute" data-testid="telegram-status">
                {connection?.status === "connected"
                  ? `${t(lang, "telegramConnected")}${connection.external_name ? " · @" + connection.external_name : ""}`
                  : connection?.status === "error"
                    ? connection.last_error || t(lang, "telegramError")
                    : connection?.status === "pending"
                      ? t(lang, "telegramPending")
                      : ""}
              </span>
            </div>
            <input
              value={telegramToken}
              onChange={(event) => setTelegramToken(event.target.value)}
              placeholder={t(lang, "telegramToken")}
              type="password"
              autoComplete="off"
              className="mt-3 w-full rounded-xl bg-panel px-3 py-2 outline-none"
              data-testid="telegram-token"
            />
            <select
              value={botId}
              onChange={(event) => setBotId(event.target.value)}
              className="mt-2 w-full rounded-xl bg-panel px-3 py-2 outline-none"
              data-testid="telegram-bot"
              aria-label={t(lang, "telegramBot")}
            >
              {bots.map((bot) => (
                <option key={bot.id} value={bot.id}>{bot.name}</option>
              ))}
            </select>
            <label className="mt-3 flex items-center gap-2 text-[14px]">
              <input type="checkbox" checked={deliver} onChange={(event) => setDeliver(event.target.checked)} />
              {t(lang, "telegramDeliver")}
            </label>
            <button
              type="button"
              className="mt-3 rounded-full bg-white px-4 py-2 text-black"
              data-testid="telegram-connect"
              onClick={() => {
                setError("");
                void fetch("/api/connections", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ provider: "telegram", token: telegramToken, bot_id: botId, deliver_routines: deliver }),
                })
                  .then(async (response) => {
                    const payload = await response.json().catch(() => ({}));
                    setTelegramToken("");
                    setConnection({
                      status: typeof payload.status === "string" ? payload.status : "error",
                      external_name: typeof payload.username === "string" ? payload.username : null,
                      last_error: typeof payload.error === "string" ? payload.error : null,
                    });
                    if (!response.ok) setError(typeof payload.error === "string" ? payload.error : t(lang, "connectionSaveFail"));
                  })
                  .catch(() => setError(t(lang, "connectionSaveFail")));
              }}
            >
              {t(lang, "telegramConnect")}
            </button>
            {connection && (
              <button
                type="button"
                className="mt-2 rounded-full px-4 py-2 text-mute"
                data-testid="telegram-disconnect"
                onClick={() => {
                  const previous = connection;
                  setError("");
                  setConnection(null);
                  const supabase = createClient();
                  void supabase.rpc("delete_connection", { p_provider: "telegram" }).then(({ error: rpcError }: { error: { message: string } | null }) => {
                    if (rpcError) {
                      setConnection(previous);
                      setError(t(lang, "deleteFail"));
                    }
                  });
                }}
              >
                {t(lang, "telegramDisconnect")}
              </button>
            )}
          </div>
          <div className="mt-3 space-y-2">
            {["Почта", "Slack", "GitHub"].map((name) => (
              <div key={name} className="flex items-center justify-between rounded-2xl bg-raised px-3 py-2 text-mute">
                <span>{name}</span>
                <span className="text-[13px]">{t(lang, "comingSoon")}</span>
              </div>
            ))}
          </div>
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
