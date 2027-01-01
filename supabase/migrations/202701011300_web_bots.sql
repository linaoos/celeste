-- Allow extra Ybot agents beyond the first two colleague slots.
alter table public.web_chats drop constraint if exists web_chats_bot_id_check;
alter table public.web_chats
  add constraint web_chats_bot_id_check check (length(bot_id) between 1 and 40);
