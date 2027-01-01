"use client";

import Link from "next/link";
import { BookOpen, Clock3, Folder, Pencil, Plus, Search, Sparkles, SquarePen, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Mascot } from "./mascot";
import { YbotLogo } from "./logo";
import { t } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";

export function Sidebar({
  onNewChat,
  onPickBot,
  onPickChat,
  onAddBot,
  onRenameChat,
  onDeleteChat,
}: {
  onNewChat: () => void;
  onPickBot: (id: string) => void;
  onPickChat: (id: string) => void;
  onAddBot: () => void;
  onRenameChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
}) {
  const { lang, bots, chats, drawer, setDrawer, preview } = useApp();
  const [query, setQuery] = useState("");
  const pinned = bots.filter((bot) => bot.pinned);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((chat) => chat.title.toLowerCase().includes(q));
  }, [chats, query]);
  const prefix = preview ? "/preview" : "";

  return (
    <>
      <div
        className={cn("fixed inset-0 z-30 bg-black/50 lg:hidden", drawer ? "block" : "hidden")}
        onClick={() => setDrawer(false)}
      />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[86%] max-w-[340px] flex-col bg-ink px-4 py-4 lg:static lg:z-0 lg:flex lg:w-[320px] lg:max-w-none lg:border-r lg:border-white/5",
          drawer ? "flex" : "hidden lg:flex",
        )}
      >
        <div className="mb-4 flex items-center gap-3">
          <YbotLogo size={36} />
          <span className="text-[18px] font-semibold">Ybot</span>
        </div>
        <label className="mb-4 flex h-11 items-center rounded-full bg-panel px-4 text-mute">
          <Search size={18} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, "search")}
            className="ml-3 min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-mute"
          />
        </label>
        <nav className="flex flex-col gap-1 text-[17px]">
          <SideLink href={`${prefix}/automations`} icon={<Clock3 size={18} />} label={t(lang, "automations")} />
          <SideLink href={`${prefix}/library`} icon={<BookOpen size={18} />} label={t(lang, "library")} />
          <SideLink href={`${prefix}/projects`} icon={<Folder size={18} />} label={t(lang, "projects")} />
          <button
            type="button"
            onClick={() => onPickBot(bots[0]?.id ?? "a")}
            className="flex items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-panel"
          >
            <Mascot bot={bots[0]} size={28} />
            {bots[0]?.name}
          </button>
          <button
            type="button"
            onClick={onAddBot}
            className="flex items-center gap-3 rounded-2xl px-2 py-2.5 text-left text-mute hover:bg-panel"
          >
            <Plus size={18} />
            {t(lang, "addBot")}
          </button>
        </nav>
        <div className="mt-4 flex items-center gap-3 rounded-full bg-blue px-4 py-3">
          <Sparkles size={18} />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{t(lang, "premium")}</div>
            <div className="truncate text-[12px] text-white/80">{t(lang, "premiumHint")}</div>
          </div>
          <span className="rounded-full bg-white px-3 py-1 text-[13px] font-medium text-blue">
            {t(lang, "upgrade")}
          </span>
        </div>
        <div className="mt-6 text-[22px] font-semibold">{t(lang, "pinned")}</div>
        <div className="mt-2 flex flex-col gap-2">
          {pinned.map((bot) => (
            <button
              key={bot.id}
              type="button"
              onClick={() => onPickBot(bot.id)}
              className="flex items-center gap-3 rounded-[22px] bg-panel px-3 py-3 text-left"
            >
              <Mascot bot={bot} size={36} star />
              <span className="text-[18px] font-medium">{bot.name}</span>
            </button>
          ))}
        </div>
        <div className="mt-5 text-[13px] uppercase tracking-wide text-mute">{t(lang, "recents")}</div>
        <div className="mt-2 flex-1 space-y-1 overflow-auto">
          {filtered.length === 0 && <p className="px-2 text-[13px] text-mute">{t(lang, "searchEmpty")}</p>}
          {filtered.map((chat) => (
            <div key={chat.id} className="flex items-center gap-1 rounded-xl hover:bg-panel">
              <button
                type="button"
                onClick={() => onPickChat(chat.id)}
                className="min-w-0 flex-1 truncate px-2 py-2 text-left text-[15px] text-white/90"
              >
                {chat.title || t(lang, "newChat")}
              </button>
              <button type="button" onClick={() => onRenameChat(chat.id)} className="p-1 text-mute" aria-label={t(lang, "renameChat")}>
                <Pencil size={14} />
              </button>
              <button type="button" onClick={() => onDeleteChat(chat.id)} className="p-1 pr-2 text-mute" aria-label={t(lang, "deleteChat")}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between">
          <YbotLogo size={40} />
          <button
            type="button"
            onClick={onNewChat}
            className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[15px] font-medium text-black"
          >
            <SquarePen size={16} /> {t(lang, "chatFab")}
          </button>
        </div>
      </aside>
    </>
  );
}

function SideLink({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-2xl px-2 py-2.5 hover:bg-panel">
      {icon}
      {label}
    </Link>
  );
}
