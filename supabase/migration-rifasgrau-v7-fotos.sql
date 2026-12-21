-- v7: varias fotos por rifa + ganadores públicos. Ejecutar UNA vez en Supabase > SQL Editor.
-- (El bucket público "raffle-images" y sus políticas ya existen desde la migración v3; no hace falta crear otro.)

alter table public.raffles add column if not exists image_urls text[] not null default '{}';
update public.raffles set image_urls = array[image_url] where image_url is not null and coalesce(array_length(image_urls,1),0) = 0;

-- Ganadores (se muestran en la página principal cuando la rifa está finalizada)
alter table public.raffles add column if not exists winner_name text;
alter table public.raffles add column if not exists winner_number bigint;

-- Las rifas finalizadas con ganador se pueden leer públicamente (las demás siguen igual que antes)
drop policy if exists "finished raffles public" on public.raffles;
create policy "finished raffles public" on public.raffles for select using (status = 'finished' and winner_name is not null);
