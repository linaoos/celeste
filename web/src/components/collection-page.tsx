"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { t, type Msg } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

type Row = { id: string; title: string; body: string };

export function CollectionPage({
  table,
  titleKey,
  emptyKey,
  titleField,
  bodyField,
}: {
  table: "web_automations" | "web_projects" | "cards";
  titleKey: Msg;
  emptyKey: Msg;
  titleField: string;
  bodyField: string;
}) {
  const lang = "ru" as const;
  const [rows, setRows] = useState<Row[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  async function reload() {
    const supabase = createClient();
    const { data } = await supabase.from(table).select("*").order("created_at", { ascending: false });
    setRows(
      (data ?? []).map((row: Record<string, unknown>) => ({
        id: String(row.id),
        title: String(row[titleField] ?? ""),
        body: String(row[bodyField] ?? ""),
      })),
    );
  }

  useEffect(() => {
    const supabase = createClient();
    void supabase
      .from(table)
      .select("*")
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        setRows(
          (data ?? []).map((row: Record<string, unknown>) => ({
            id: String(row.id),
            title: String(row[titleField] ?? ""),
            body: String(row[bodyField] ?? ""),
          })),
        );
      });
  }, [table, titleField, bodyField]);

  async function add() {
    if (!title.trim()) return;
    const supabase = createClient();
    await supabase.from(table).insert({
      [titleField]: title.trim(),
      [bodyField]: body.trim() || title.trim(),
    } as never);
    setTitle("");
    setBody("");
    await reload();
  }

  return (
    <main className="h-dvh overflow-auto bg-ink px-4 py-5 pb-[max(20px,var(--safe-bottom))] pt-[max(16px,var(--safe-top))] text-text">
      <div className="mb-5 flex items-center gap-3">
        <Link href="/chat" className="grid h-10 w-10 place-items-center rounded-full bg-panel">
          ‹
        </Link>
        <h1 className="text-[28px] font-semibold">{t(lang, titleKey)}</h1>
      </div>
      <p className="mb-4 text-[14px] text-mute">
        {table === "web_automations" ? t(lang, "automationsNote") : t(lang, "projectsNote")}
      </p>
      <div className="mb-5 rounded-[22px] bg-panel p-4">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t(lang, titleKey)}
          className="mb-2 w-full rounded-xl bg-raised px-3 py-2 outline-none"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="mb-3 min-h-20 w-full rounded-xl bg-raised px-3 py-2 outline-none"
        />
        <button type="button" onClick={() => void add()} className="rounded-full bg-white px-4 py-2 text-black">
          {t(lang, "add")}
        </button>
      </div>
      {rows.length === 0 && <p className="text-mute">{t(lang, emptyKey)}</p>}
      <div className="space-y-3">
        {rows.map((row) => (
          <article key={row.id} className="rounded-[22px] bg-panel p-4">
            <h2 className="font-semibold">{row.title}</h2>
            <p className="mt-1 whitespace-pre-wrap text-mute">{row.body}</p>
          </article>
        ))}
      </div>
    </main>
  );
}
