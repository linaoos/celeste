"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Clock3, Folder, GraduationCap, KeyRound, Pin, PinOff, Pencil, Plus, Search, SquarePen, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Drawer } from "vaul";
import { Mascot } from "./mascot";
import { t } from "@/lib/i18n";
import { searchMessageChatIds } from "@/lib/data";
import { useApp } from "@/lib/store";
import { createClient } from "@/lib/supabase/client";

export function Sidebar({
  onNewChat,
  onPickBot,
  onPickChat,
  onAddBot,
  onRenameChat,
  onDeleteChat,
  onTogglePin,
  onDeleteBot,
}: {
  onNewChat: () => void;
  onPickBot: (id: string) => void;
  onPickChat: (id: string) => void;
  onAddBot: () => void;
  onRenameChat: (id: string, title: string) => void;
  onDeleteChat: (id: string) => void;
  onTogglePin: (id: string) => void;
  onDeleteBot: (id: string) => void;
}) {
  const router = useRouter();
  const { lang, bots, chats, drawer, setDrawer, preview } = useApp();
  const [query, setQuery] = useState("");
  const [email, setEmail] = useState("");
  const [confirm, setConfirm] = useState<{ kind: "chat" | "bot"; id: string } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [messageHits, setMessageHits] = useState<string[]>([]);
  const pinned = bots.filter((bot) => bot.pinned);
  const unpinned = bots.filter((bot) => !bot.pinned);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((chat) => chat.title.toLowerCase().includes(q) || messageHits.includes(chat.id));
  }, [chats, query, messageHits]);

  useEffect(() => {
    const q = query.trim();
    if (!q || preview) return;
    const timer = window.setTimeout(() => {
      void searchMessageChatIds(q).then(setMessageHits);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query, preview]);
  const prefix = preview ? "/preview" : "";

  useEffect(() => {
    if (preview) return;
    const supabase = createClient();
    void supabase.auth.getUser().then(({ data }: { data: { user: { email?: string } | null } }) => {
      setEmail(data.user?.email ?? "");
    });
  }, [preview]);

  const body = (
    <div className="flex h-full min-h-0 flex-col px-4 pb-[max(16px,var(--safe-bottom))] pt-[max(16px,var(--safe-top))]">
      <div className="mb-4 flex shrink-0 items-center gap-3">
        <span className="text-[18px] font-semibold">Ybot</span>
        <button type="button" onClick={() => setDrawer(false)} className="ml-auto grid h-10 w-10 place-items-center rounded-full bg-panel lg:hidden" aria-label={t(lang, "close")}>
          <X size={18} />
        </button>
      </div>
      <label className="mb-4 flex h-11 shrink-0 items-center rounded-full bg-panel px-4 text-mute">
        <Search size={18} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(lang, "search")}
          className="ml-3 min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-mute"
        />
      </label>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" data-testid="sidebar-scroll">
      <nav className="flex flex-col gap-1 text-[17px]">
        <SideLink href={`${prefix}/automations`} icon={<Clock3 size={18} />} label={t(lang, "automations")} />
        {!preview && <SideLink href="/settings" icon={<KeyRound size={18} />} label={t(lang, "settings")} />}
        <SideLink href={`${prefix}/library`} icon={<BookOpen size={18} />} label={t(lang, "library")} />
        <SideLink href={`${prefix}/projects`} icon={<Folder size={18} />} label={t(lang, "projects")} />
        {!preview && <SideLink href="/study" icon={<GraduationCap size={18} />} label={t(lang, "study")} />}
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
          <div key={bot.id} className="flex items-center gap-1 rounded-[22px] bg-panel px-2 py-2">
            <button type="button" onClick={() => onPickBot(bot.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
              <Mascot bot={bot} size={36} />
              <span className="truncate text-[18px] font-medium">{bot.name}</span>
            </button>
            <button type="button" onClick={() => onTogglePin(bot.id)} className="p-2 text-mute" aria-label={t(lang, "unpinBot")}>
              <PinOff size={15} />
            </button>
            {bots.length > 1 && (
              <button type="button" onClick={() => setConfirm({ kind: "bot", id: bot.id })} className="p-2 text-mute" aria-label={t(lang, "deleteBot")}>
                <Trash2 size={15} />
              </button>
            )}
          </div>
        ))}
      </div>
      {unpinned.length > 0 && (
        <>
          <div className="mt-5 text-[13px] uppercase tracking-wide text-mute">{t(lang, "unpinned")}</div>
          <div className="mt-2 flex flex-col gap-2">
            {unpinned.map((bot) => (
              <div key={bot.id} className="flex items-center gap-1 rounded-[22px] px-2 py-2 hover:bg-panel">
                <button type="button" onClick={() => onPickBot(bot.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <Mascot bot={bot} size={32} />
                  <span className="truncate text-[16px]">{bot.name}</span>
                </button>
                <button type="button" onClick={() => onTogglePin(bot.id)} className="p-2 text-mute" aria-label={t(lang, "pinBot")}>
                  <Pin size={15} />
                </button>
                {bots.length > 1 && (
                  <button type="button" onClick={() => setConfirm({ kind: "bot", id: bot.id })} className="p-2 text-mute" aria-label={t(lang, "deleteBot")}>
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
      <div className="mt-5 text-[13px] uppercase tracking-wide text-mute">{t(lang, "recents")}</div>
      <div className="mt-2 space-y-1">
        {filtered.length === 0 && <p className="px-2 text-[14px] text-mute">{query ? t(lang, "searchEmpty") : t(lang, "emptyRecents")}</p>}
        {filtered.map((chat) => (
          <div key={chat.id} className="flex items-center gap-1 rounded-xl hover:bg-panel">
            {renaming === chat.id ? (
              <form
                className="flex min-w-0 flex-1 items-center gap-1 px-2 py-1"
                onSubmit={(event) => {
                  event.preventDefault();
                  const title = draft.trim();
                  if (title) onRenameChat(chat.id, title);
                  setRenaming(null);
                }}
              >
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onFocus={(event) => {
                    event.currentTarget.setSelectionRange(0, 0);
                    event.currentTarget.scrollLeft = 0;
                  }}
                  className="min-w-0 flex-1 bg-transparent text-[15px] outline-none"
                  autoFocus
                />
              </form>
            ) : (
              <button
                type="button"
                onClick={() => onPickChat(chat.id)}
                className="flex min-w-0 flex-1 items-center gap-2 truncate px-2 py-2 text-left text-[15px] text-white/90"
              >
                <span className="truncate">{chat.title || t(lang, "newChat")}</span>
                {(chat.unread_count ?? 0) > 0 && (
                  <span className="flex items-center gap-1" data-testid="unread-badge">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#3aa0ff]" data-testid="unread-dot" />
                    <span className="text-[11px] text-mute">{chat.unread_count}</span>
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setRenaming(chat.id);
                setDraft(chat.title);
              }}
              className="p-1 text-mute"
              aria-label={t(lang, "renameChat")}
            >
              <Pencil size={14} />
            </button>
            <button type="button" onClick={() => setConfirm({ kind: "chat", id: chat.id })} className="p-1 pr-2 text-mute" aria-label={t(lang, "deleteChat")}>
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
      </div>
      <div className="mt-3 flex shrink-0 items-center gap-3 rounded-[18px] bg-panel px-3 py-2">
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
      {confirm && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-[22px] bg-panel p-4">
            <p className="text-[16px]">{confirm.kind === "chat" ? t(lang, "confirmDeleteChat") : t(lang, "confirmDeleteBot")}</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirm(null)} className="rounded-full px-3 py-2 text-mute">{t(lang, "cancel")}</button>
              <button
                type="button"
                data-testid="confirm-delete"
                onClick={() => {
                  if (confirm.kind === "chat") onDeleteChat(confirm.id);
                  else onDeleteBot(confirm.id);
                  setConfirm(null);
                }}
                className="rounded-full bg-white px-3 py-2 text-black"
              >
                {t(lang, "confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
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
