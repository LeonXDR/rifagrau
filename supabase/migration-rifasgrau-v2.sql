-- Ejecutar DESPUÉS de schema.sql en Supabase > SQL Editor.
-- Operaciones atómicas y seguras para reservas y comprobantes.
create or replace function public.get_available_numbers(p_raffle_id uuid, p_limit integer default 250)
returns table(number_value bigint)
language sql
stable
security definer
set search_path = public
as $$
  select n
  from public.raffles r
  cross join lateral generate_series(r.number_start, coalesce(r.number_end, r.number_start + 999999)) as n
  where r.id = p_raffle_id
    and r.status = 'active'
    and not exists (
      select 1 from public.raffle_numbers rn
      where rn.raffle_id = r.id and rn.number_value = n
        and (rn.status = 'confirmed' or (rn.status in ('reserved','pending_payment') and rn.reserved_until > now()))
    )
  order by n
  limit greatest(1, least(coalesce(p_limit,250),1000));
$$;

create or replace function public.reserve_raffle_numbers(p_raffle_id uuid, p_numbers bigint[])
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_user uuid := auth.uid(); v_raffle public.raffles%rowtype; v_order uuid; v_count integer; v_total numeric;
begin
  if v_user is null then raise exception 'Debes iniciar sesión.'; end if;
  if p_numbers is null or cardinality(p_numbers) < 1 or cardinality(p_numbers) > 20 then raise exception 'Selecciona entre 1 y 20 números.'; end if;
  if cardinality(p_numbers) <> (select count(distinct x) from unnest(p_numbers) x) then raise exception 'Hay números repetidos.'; end if;
  select * into v_raffle from public.raffles where id=p_raffle_id and status='active' for update;
  if not found then raise exception 'La rifa no está disponible.'; end if;
  if exists(select 1 from unnest(p_numbers) x where x < v_raffle.number_start or (v_raffle.number_end is not null and x > v_raffle.number_end)) then raise exception 'Número fuera del rango de la rifa.'; end if;
  update public.raffle_numbers set status='released', order_id=null, user_id=null, reserved_until=null
    where raffle_id=p_raffle_id and status in ('reserved','pending_payment') and reserved_until <= now();
  if exists(select 1 from public.raffle_numbers where raffle_id=p_raffle_id and number_value=any(p_numbers) and (status='confirmed' or (status in ('reserved','pending_payment') and reserved_until>now()))) then
    raise exception 'Uno o más números ya no están disponibles. Actualiza la lista.';
  end if;
  select count(*) into v_count from public.raffle_numbers where raffle_id=p_raffle_id and user_id=v_user and status in ('reserved','pending_payment','confirmed');
  if v_raffle.max_per_user is not null and v_count + cardinality(p_numbers) > v_raffle.max_per_user then raise exception 'Superaste el máximo de números por usuario.'; end if;
  v_total := v_raffle.price * cardinality(p_numbers);
  insert into public.orders(user_id,raffle_id,currency,subtotal,status) values(v_user,p_raffle_id,v_raffle.currency,v_total,'pending') returning id into v_order;
  insert into public.raffle_numbers(raffle_id,number_value,status,order_id,user_id,reserved_until)
    select p_raffle_id,x,'pending_payment',v_order,v_user,now()+make_interval(mins=>v_raffle.reservation_minutes) from unnest(p_numbers) x
    on conflict (raffle_id,number_value) do update
      set status='pending_payment', order_id=excluded.order_id, user_id=excluded.user_id, reserved_until=excluded.reserved_until
      where public.raffle_numbers.status='released';
  return v_order;
end;
$$;

create or replace function public.submit_payment_proof(p_order_id uuid,p_proof_path text,p_payment_method_id uuid,p_reference text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
 if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
 if not exists(select 1 from public.orders where id=p_order_id and user_id=auth.uid() and status='pending') then raise exception 'Orden no válida o ya enviada.'; end if;
 if split_part(p_proof_path,'/',1) <> auth.uid()::text or split_part(p_proof_path,'/',2) <> p_order_id::text then raise exception 'Ruta de comprobante no válida.'; end if;
 if not exists(select 1 from public.raffle_numbers where order_id=p_order_id and status='pending_payment' and reserved_until>now()) then raise exception 'La reserva expiró. Vuelve a elegir tus números.'; end if;
 if not exists(select 1 from public.payment_methods where id=p_payment_method_id and is_active=true) then raise exception 'Método de pago no disponible.'; end if;
 update public.orders set proof_path=p_proof_path,payment_method_id=p_payment_method_id,payment_reference=nullif(p_reference,''),status='pending'
 where id=p_order_id and user_id=auth.uid();
end;
$$;

create or replace function public.admin_review_order(p_order_id uuid,p_decision text,p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_order public.orders%rowtype;
begin
 if not public.is_admin() then raise exception 'Solo administración puede revisar comprobantes.'; end if;
 if p_decision not in ('approved','rejected') then raise exception 'Decisión no válida.'; end if;
 select * into v_order from public.orders where id=p_order_id for update;
 if not found or v_order.status <> 'pending' or v_order.proof_path is null then raise exception 'Orden no pendiente o sin comprobante.'; end if;
 if p_decision='approved' then
   update public.orders set status='approved',admin_note=p_note,reviewed_by=auth.uid(),reviewed_at=now() where id=p_order_id;
   update public.raffle_numbers set status='confirmed',reserved_until=null where order_id=p_order_id;
   update public.raffles set sold=sold+(select count(*) from public.raffle_numbers where order_id=p_order_id) where id=v_order.raffle_id;
 else
   update public.orders set status='rejected',admin_note=p_note,reviewed_by=auth.uid(),reviewed_at=now() where id=p_order_id;
   update public.raffle_numbers set status='released',reserved_until=null,order_id=null,user_id=null where order_id=p_order_id;
 end if;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
 values(auth.uid(),'review_payment','order',p_order_id::text,jsonb_build_object('decision',p_decision));
end;
$$;

revoke all on function public.get_available_numbers(uuid,integer) from public;
grant execute on function public.get_available_numbers(uuid,integer) to anon, authenticated;
revoke all on function public.reserve_raffle_numbers(uuid,bigint[]) from public;
grant execute on function public.reserve_raffle_numbers(uuid,bigint[]) to authenticated;
revoke all on function public.submit_payment_proof(uuid,text,uuid,text) from public;
grant execute on function public.submit_payment_proof(uuid,text,uuid,text) to authenticated;
revoke all on function public.admin_review_order(uuid,text,text) from public;
grant execute on function public.admin_review_order(uuid,text,text) to authenticated;

-- Storage privado para comprobantes. No crear URL pública.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('payment-proofs','payment-proofs',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "users upload own payment proofs" on storage.objects;
create policy "users upload own payment proofs" on storage.objects for insert to authenticated
with check (bucket_id='payment-proofs' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "users read own payment proofs or admin" on storage.objects;
create policy "users read own payment proofs or admin" on storage.objects for select to authenticated
using (bucket_id='payment-proofs' and ((storage.foldername(name))[1]=auth.uid()::text or public.is_admin()));

-- El rol admin se asigna manualmente DESPUÉS de registrar la cuenta:
-- insert into public.user_roles(user_id,role)
-- select id,'admin' from auth.users where email='TU_CORREO_ADMIN';
