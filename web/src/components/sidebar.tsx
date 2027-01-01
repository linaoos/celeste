"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Clock3, Folder, Pencil, Plus, Search, SquarePen, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Drawer } from "vaul";
import { Mascot } from "./mascot";
import { YbotLogo } from "./logo";
import { t } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { createClient } from "@/lib/supabase/client";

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
  const router = useRouter();
  const { lang, bots, chats, drawer, setDrawer, preview } = useApp();
  const [query, setQuery] = useState("");
  const [email, setEmail] = useState("");
  const pinned = bots.filter((bot) => bot.pinned);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((chat) => chat.title.toLowerCase().includes(q));
  }, [chats, query]);
  const prefix = preview ? "/preview" : "";

  useEffect(() => {
    if (preview) return;
    const supabase = createClient();
    void supabase.auth.getUser().then(({ data }) => {
      setEmail(data.user?.email ?? "");
    });
  }, [preview]);

  const body = (
    <div className="flex h-full flex-col px-4 pb-[max(16px,var(--safe-bottom))] pt-[max(16px,var(--safe-top))]">
      <div className="mb-4 flex items-center gap-3">
        <YbotLogo size={40} />
        <span className="text-[18px] font-semibold">Ybot</span>
        <button type="button" onClick={() => setDrawer(false)} className="ml-auto grid h-10 w-10 place-items-center rounded-full bg-panel lg:hidden" aria-label={t(lang, "close")}>
          ×
        </button>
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
          onClick={onAddBot}
          className="flex items-center gap-3 rounded-2xl px-2 py-2.5 text-left text-mute hover:bg-panel"
        >
          <Plus size={18} />
          {t(lang, "addBot")}
        </button>
      </nav>
      <div className="mt-6 text-[22px] font-semibold">{t(lang, "pinned")}</div>
      <div className="mt-2 flex flex-col gap-2">
        {pinned.map((bot) => (
          <button
            key={bot.id}
            type="button"
            onClick={() => onPickBot(bot.id)}
            className="flex items-center gap-3 rounded-[22px] bg-panel px-3 py-3 text-left"
          >
            <Mascot bot={bot} size={36} />
            <span className="text-[18px] font-medium">{bot.name}</span>
          </button>
        ))}
      </div>
      <div className="mt-5 text-[13px] uppercase tracking-wide text-mute">{t(lang, "recents")}</div>
      <div className="mt-2 min-h-0 flex-1 space-y-1 overflow-auto">
        {filtered.length === 0 && <p className="px-2 text-[14px] text-mute">{query ? t(lang, "searchEmpty") : t(lang, "emptyRecents")}</p>}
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
      <div className="mt-3 flex items-center gap-3 rounded-[18px] bg-panel px-3 py-2">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-raised text-[14px] font-semibold">
          {(email || "Y").slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px]">{email || t(lang, "profile")}</div>
          {!preview && (
            <button
              type="button"
              className="text-[12px] text-mute"
              onClick={() => {
                const supabase = createClient();
                void supabase.auth.signOut().then(() => {
                  router.replace("/");
                });
              }}
            >
              {t(lang, "signOut")}
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onNewChat}
          className="flex items-center gap-2 rounded-full bg-white px-3 py-2 text-[14px] font-medium text-black"
        >
          <SquarePen size={15} /> {t(lang, "chatFab")}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden h-dvh w-[320px] shrink-0 border-r border-white/5 bg-ink lg:flex lg:flex-col">{body}</aside>
      <Drawer.Root open={drawer} onOpenChange={setDrawer} direction="left" shouldScaleBackground={false}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-40 bg-black/65 lg:hidden" />
          <Drawer.Content
            className="fixed inset-y-0 left-0 z-50 flex h-dvh w-full flex-col bg-ink outline-none lg:hidden"
          >
            <Drawer.Title className="sr-only">Ybot</Drawer.Title>
            {body}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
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
