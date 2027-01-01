"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { t } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

export default function LibraryPage() {
  const lang = "ru" as const;
  const [cards, setCards] = useState<{ id: string; title: string; markdown: string }[]>([]);
  const [memories, setMemories] = useState<{ id: string; content: string }[]>([]);

  useEffect(() => {
    const supabase = createClient();
    void supabase.from("cards").select("id,title,markdown").order("created_at", { ascending: false }).then(({ data }) => {
      setCards((data ?? []) as typeof cards);
    });
    void supabase.from("memories").select("id,content").order("created_at", { ascending: false }).then(({ data }) => {
      setMemories((data ?? []) as typeof memories);
    });
  }, []);

  return (
    <main className="h-dvh overflow-auto bg-ink px-4 py-5 pb-[max(20px,var(--safe-bottom))] pt-[max(16px,var(--safe-top))]">
      <div className="mb-5 flex items-center gap-3">
        <Link href="/chat" className="grid h-10 w-10 place-items-center rounded-full bg-panel">
          ‹
        </Link>
        <h1 className="text-[28px] font-semibold">{t(lang, "library")}</h1>
      </div>
      {cards.length === 0 && memories.length === 0 && <p className="text-mute">{t(lang, "emptyLibrary")}</p>}
      <div className="space-y-3">
        {cards.map((card) => (
          <article key={card.id} className="rounded-[22px] bg-panel p-4">
            <h2 className="font-semibold">{card.title}</h2>
            <p className="mt-1 whitespace-pre-wrap text-mute">{card.markdown}</p>
          </article>
        ))}
        {memories.map((memory) => (
          <article key={memory.id} className="rounded-[22px] bg-panel p-4 text-mute">
            {memory.content}
          </article>
        ))}
      </div>
    </main>
  );
}
