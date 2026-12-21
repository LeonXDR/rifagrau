-- v6: música configurable desde el panel admin. Ejecutar UNA vez en Supabase > SQL Editor.
create table if not exists public.site_settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;
drop policy if exists "settings public read" on public.site_settings;
create policy "settings public read" on public.site_settings for select using (true);
drop policy if exists "admins manage settings" on public.site_settings;
create policy "admins manage settings" on public.site_settings for all using (public.is_admin()) with check (public.is_admin());
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('site-audio','site-audio',true,15728640,array['audio/mpeg','audio/mp3','audio/ogg','audio/wav','audio/x-wav','audio/mp4','audio/aac','audio/webm'])
on conflict(id) do update set public=true,file_size_limit=15728640,allowed_mime_types=array['audio/mpeg','audio/mp3','audio/ogg','audio/wav','audio/x-wav','audio/mp4','audio/aac','audio/webm'];

drop policy if exists "admins upload site audio" on storage.objects;
create policy "admins upload site audio" on storage.objects for insert to authenticated with check (bucket_id='site-audio' and public.is_admin());
drop policy if exists "admins delete site audio" on storage.objects;
create policy "admins delete site audio" on storage.objects for delete to authenticated using (bucket_id='site-audio' and public.is_admin());
drop policy if exists "site audio public read" on storage.objects;
create policy "site audio public read" on storage.objects for select to anon, authenticated using (bucket_id='site-audio');
