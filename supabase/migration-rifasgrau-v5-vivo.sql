-- v5: "En vivo" con compras REALES aprobadas (solo primer nombre y cantidad). Ejecutar una vez en SQL Editor.
create or replace function public.recent_purchases(p_raffle_id uuid)
returns table(first_name text, qty bigint, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(nullif(split_part(coalesce(u.raw_user_meta_data->>'full_name',''),' ',1),''),'Alguien') as first_name,
         (select count(*) from public.raffle_numbers rn where rn.order_id=o.id) as qty,
         o.reviewed_at as created_at
  from public.orders o
  join auth.users u on u.id=o.user_id
  join public.raffles r on r.id=o.raffle_id and r.status='active'
  where o.raffle_id=p_raffle_id and o.status='approved'
  order by o.reviewed_at desc nulls last
  limit 8;
$$;
revoke all on function public.recent_purchases(uuid) from public;
grant execute on function public.recent_purchases(uuid) to anon, authenticated;
