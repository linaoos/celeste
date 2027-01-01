"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listLibraryMessages } from "@/lib/data";
import { t } from "@/lib/i18n";
import type { MessageRow } from "@/lib/types";

export default function LibraryPage() {
  const lang = "ru" as const;
  const [rows, setRows] = useState<MessageRow[]>([]);

  useEffect(() => {
    void listLibraryMessages().then(setRows);
  }, []);

  const images = rows.filter((row) => row.kind === "image" || typeof row.payload.image === "string");
  const files = rows.filter((row) => {
    if (typeof row.payload.image === "string") return false;
    const name = typeof row.payload.name === "string" ? row.payload.name.toLowerCase() : "";
    const mime = typeof row.payload.mime === "string" ? row.payload.mime : "";
    return row.kind === "file" || mime === "application/pdf" || name.endsWith(".pdf");
  });
  const saved = rows.filter((row) => row.payload.saved === true && row.kind !== "image" && row.kind !== "file");

  return (
    <main className="h-dvh overflow-auto bg-ink px-4 py-5 pb-[max(20px,var(--safe-bottom))] pt-[max(16px,var(--safe-top))]">
      <div className="mx-auto w-full max-w-3xl">
      <div className="mb-5 flex items-center gap-3">
        <Link href="/chat" className="grid h-10 w-10 place-items-center rounded-full bg-panel">
          ‹
        </Link>
        <h1 className="text-[28px] font-semibold">{t(lang, "library")}</h1>
      </div>
      {rows.length === 0 && <p className="text-mute">{t(lang, "emptyLibrary")}</p>}
      <LibrarySection title={t(lang, "libraryImages")} empty={images.length === 0}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map((row) => {
            const src = typeof row.payload.image === "string" ? row.payload.image : typeof row.payload.url === "string" ? row.payload.url : "";
            if (!src) return null;
            return (
              <a key={row.id} href={src} target="_blank" rel="noreferrer" className="overflow-hidden rounded-[18px] bg-panel">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={row.content} className="aspect-square w-full object-cover" />
              </a>
            );
          })}
        </div>
      </LibrarySection>
      <LibrarySection title={t(lang, "libraryFiles")} empty={files.length === 0}>
        {files.map((row) => (
          <article key={row.id} className="rounded-[18px] bg-panel p-4">
            <h2 className="font-medium">{typeof row.payload.name === "string" ? row.payload.name : row.content}</h2>
            <p className="mt-1 line-clamp-3 text-[14px] text-mute">{row.content}</p>
          </article>
        ))}
      </LibrarySection>
      <LibrarySection title={t(lang, "librarySaved")} empty={saved.length === 0}>
        {saved.map((row) => (
          <article key={row.id} className="rounded-[18px] bg-panel p-4 text-[15px] leading-6">
            {row.content}
          </article>
        ))}
      </LibrarySection>
      </div>
    </main>
  );
}

function LibrarySection({ title, empty, children }: { title: string; empty: boolean; children: React.ReactNode }) {
  if (empty) return null;
  return (
    <section className="mb-6">
      <h2 className="mb-3 text-[15px] text-mute">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}
