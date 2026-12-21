-- v4: "Quitar" ahora elimina la rifa por completo (con sus números y órdenes). Ejecutar en Supabase > SQL Editor.
create or replace function public.admin_delete_raffle(p_raffle_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare v_title text; v_orders integer; v_approved integer;
begin
  if not public.is_admin() then raise exception 'Solo administración puede borrar rifas.'; end if;
  select title into v_title from public.raffles where id=p_raffle_id;
  if not found then raise exception 'La rifa no existe.'; end if;
  select count(*), count(*) filter (where status='approved') into v_orders, v_approved from public.orders where raffle_id=p_raffle_id;
  delete from public.raffle_numbers where raffle_id=p_raffle_id;
  delete from public.orders where raffle_id=p_raffle_id;
  delete from public.raffles where id=p_raffle_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values(auth.uid(),'delete_raffle','raffle',p_raffle_id::text,jsonb_build_object('title',v_title,'orders_deleted',v_orders,'approved_orders_deleted',v_approved));
  return 'deleted';
end;
$$;
revoke all on function public.admin_delete_raffle(uuid) from public;
grant execute on function public.admin_delete_raffle(uuid) to authenticated;
