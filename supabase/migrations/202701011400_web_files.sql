-- Private files for generated images and chat attachments.
-- Paths are always "<user id>/<file>". Do not edit earlier migrations.

insert into storage.buckets (id, name, public, file_size_limit)
values ('ybot-files', 'ybot-files', false, 8388608)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit;

drop policy if exists ybot_files_select on storage.objects;
drop policy if exists ybot_files_insert on storage.objects;
drop policy if exists ybot_files_update on storage.objects;
drop policy if exists ybot_files_delete on storage.objects;

create policy ybot_files_select
on storage.objects
for select
to authenticated
using (
  bucket_id = 'ybot-files'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy ybot_files_insert
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'ybot-files'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy ybot_files_update
on storage.objects
for update
to authenticated
using (
  bucket_id = 'ybot-files'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'ybot-files'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy ybot_files_delete
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'ybot-files'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create index if not exists web_messages_library
  on public.web_messages (user_id, created_at desc);
