"use client";

import { X } from "lucide-react";
import { Favicon } from "@/components/favicon";
import { t, type Lang } from "@/lib/i18n";
import { sourcesLabel, type SourceRef } from "@/lib/sources";

export function SourcesPill({
  lang,
  sources,
  onOpen,
}: {
  lang: Lang;
  sources: SourceRef[];
  onOpen: () => void;
}) {
  if (sources.length === 0) return null;
  return (
    <button
      type="button"
      data-testid="sources-pill"
      onClick={onOpen}
      className="inline-flex items-center gap-2 rounded-full bg-panel px-2.5 py-1.5 text-[13px] text-text"
    >
      <span className="flex items-center">
        {sources.slice(0, 3).map((source, index) => (
          <span key={source.url} className="rounded-full ring-2 ring-ink" style={{ marginLeft: index === 0 ? 0 : -6 }}>
            <Favicon domain={source.domain} size={18} />
          </span>
        ))}
      </span>
      <span>{sourcesLabel(sources.length, lang)}</span>
    </button>
  );
}

export function SourcesPanel({
  lang,
  sources,
  onClose,
}: {
  lang: Lang;
  sources: SourceRef[];
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 lg:items-stretch lg:justify-end" data-testid="sources-sheet">
      <button type="button" className="absolute inset-0" aria-label={t(lang, "close")} onClick={onClose} />
      <aside className="relative z-10 flex max-h-[78vh] w-full flex-col rounded-t-[24px] bg-panel lg:h-full lg:max-h-none lg:w-[380px] lg:rounded-none">
        <div className="flex items-center justify-between px-4 py-3">
          <span className="font-medium">{sourcesLabel(sources.length, lang)}</span>
          <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-raised" aria-label={t(lang, "close")}>
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-1 overflow-auto px-3 pb-4">
          {sources.map((source) => (
            <a
              key={source.url}
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-raised"
            >
              <Favicon domain={source.domain} size={28} />
              <span className="min-w-0">
                <span className="block truncate text-[14px]">{source.title}</span>
                <span className="block truncate text-[12px] text-mute">{source.domain}</span>
              </span>
            </a>
          ))}
        </div>
      </aside>
    </div>
  );
}
