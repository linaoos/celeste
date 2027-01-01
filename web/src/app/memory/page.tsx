"use client";

import { BackButton } from "@/components/back-button";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { deleteBotMemory, listBotMemories, saveBotMemory, type BotMemory } from "@/lib/data";
import { t } from "@/lib/i18n";

const lang = "ru" as const;

export default function MemoryPage() {
  return (
    <Suspense>
      <MemoryScreen />
    </Suspense>
  );
}

function MemoryScreen() {
  const botId = useSearchParams().get("bot") || "";
  const [rows, setRows] = useState<BotMemory[]>([]);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function reload(id: string) {
    setRows(await listBotMemories(id));
  }

  useEffect(() => {
    if (!botId) return;
    void listBotMemories(botId)
      .then(setRows)
      .catch(() => setError(t(lang, "memoryLoadFail")));
  }, [botId]);

  return (
    <main className="h-dvh overflow-auto bg-ink px-4 py-5 pb-[max(20px,var(--safe-bottom))] pt-[max(16px,var(--safe-top))] text-text">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-5 flex items-center gap-3">
          <BackButton fallback="/chat" />
          <h1 className="text-[28px] font-semibold">{t(lang, "memory")}</h1>
        </div>
        <p className="mb-4 text-[14px] text-mute">{t(lang, "memoryNote")}</p>
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value.slice(0, 500))}
          placeholder={t(lang, "memoryPlaceholder")}
          className="min-h-24 w-full rounded-[18px] bg-panel px-4 py-3 outline-none"
          data-testid="memory-draft"
        />
        <button
          type="button"
          className="mt-3 rounded-full bg-white px-4 py-2 text-black"
          data-testid="memory-save"
          onClick={() => {
            if (!botId || !draft.trim()) return;
            void saveBotMemory(botId, draft, editing ?? undefined)
              .then(async () => {
                setDraft("");
                setEditing(null);
                await reload(botId);
              })
              .catch(() => setError(t(lang, "memorySaveFail")));
          }}
        >
          {editing ? t(lang, "save") : t(lang, "add")}
        </button>
        {error && <p className="mt-3 text-[14px] text-[#ff7a6e]">{error}</p>}
        <div className="mt-5 space-y-2" data-testid="memory-list">
          {rows.length === 0 && <p className="text-[14px] text-mute">{t(lang, "memoryEmpty")}</p>}
          {rows.map((row) => (
            <div key={row.id} className="rounded-[18px] bg-panel px-4 py-3" data-testid="memory-item">
              <p className="text-[15px] leading-6">{row.content}</p>
              <div className="mt-2 flex gap-3 text-[13px] text-mute">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(row.id);
                    setDraft(row.content);
                  }}
                >
                  {t(lang, "edit")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    void deleteBotMemory(row.id).then(() => reload(botId)).catch(() => setError(t(lang, "deleteFail")));
                  }}
                >
                  {t(lang, "delete")}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
