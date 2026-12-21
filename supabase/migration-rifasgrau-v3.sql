-- v3: fotos de rifas + borrar rifas + permisos. Ejecutar UNA vez en Supabase > SQL Editor.

-- Permisos de tablas (necesarios en proyectos nuevos de Supabase)
grant usage on schema public to anon, authenticated;
grant select on public.raffles, public.payment_methods to anon, authenticated;
grant select on public.orders, public.raffle_numbers, public.user_roles, public.profiles, public.notifications, public.audit_logs to authenticated;
grant insert, update, delete on public.raffles, public.payment_methods to authenticated;
grant update on public.profiles, public.notifications to authenticated;

-- Bucket público para fotos de rifas (solo el admin puede subir)
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('raffle-images','raffle-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "admins upload raffle images" on storage.objects;
create policy "admins upload raffle images" on storage.objects for insert to authenticated
with check (bucket_id='raffle-images' and public.is_admin());
drop policy if exists "admins update raffle images" on storage.objects;
create policy "admins update raffle images" on storage.objects for update to authenticated
using (bucket_id='raffle-images' and public.is_admin());
drop policy if exists "admins delete raffle images" on storage.objects;
create policy "admins delete raffle images" on storage.objects for delete to authenticated
using (bucket_id='raffle-images' and public.is_admin());
drop policy if exists "raffle images public read" on storage.objects;
create policy "raffle images public read" on storage.objects for select to anon, authenticated
using (bucket_id='raffle-images');

-- Borrar rifa: si nunca tuvo órdenes se elimina; si ya tuvo, se archiva (cancelled) para no perder el historial de pagos.
create or replace function public.admin_delete_raffle(p_raffle_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Solo administración puede borrar rifas.'; end if;
  if not exists(select 1 from public.raffles where id=p_raffle_id) then raise exception 'La rifa no existe.'; end if;
  if exists(select 1 from public.orders where raffle_id=p_raffle_id) then
    update public.raffles set status='cancelled' where id=p_raffle_id;
    update public.raffle_numbers set status='released',order_id=null,user_id=null,reserved_until=null
      where raffle_id=p_raffle_id and status in ('reserved','pending_payment');
    insert into public.audit_logs(actor_id,action,entity_type,entity_id) values(auth.uid(),'archive_raffle','raffle',p_raffle_id::text);
    return 'archived';
  end if;
  delete from public.raffles where id=p_raffle_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id) values(auth.uid(),'delete_raffle','raffle',p_raffle_id::text);
  return 'deleted';
end;
$$;
revoke all on function public.admin_delete_raffle(uuid) from public;
grant execute on function public.admin_delete_raffle(uuid) to authenticated;
