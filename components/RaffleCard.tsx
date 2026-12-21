import Link from "next/link";
import { CalendarDays, Gift } from "lucide-react";
import { type Raffle, dateText, gallery, money, percentOf } from "@/lib/raffle";

export default function RaffleCard({ r, hot = false }: { r: Raffle; hot?: boolean }) {
  const img = gallery(r)[0];
  const pct = percentOf(r);
  const soldOut = pct >= 100;
  return (
    <Link href={`/rifa/${r.id}`} className="raffle-card panel-gold flex flex-col overflow-hidden rounded-[26px]">
      <div className="poster aspect-[4/3]">
        {img
          ? <img src={img} alt={r.title} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
          : <div className="absolute inset-0 grid place-items-center text-[#f6b93b]/70"><Gift size={64} aria-hidden /></div>}
        <span className={`badge ${soldOut ? "b-off" : "b-ok"} absolute left-3 top-3 z-10 backdrop-blur`}><span className="live-dot" />{soldOut ? "Agotada" : "Venta activa"}</span>
        {hot && !soldOut && <span className="badge b-gold absolute right-3 top-3 z-10">Popular</span>}
        <div className="absolute inset-x-4 bottom-3 z-10">
          <h3 className="font-display text-3xl leading-[.95] text-white drop-shadow">{r.title}</h3>
          {r.prize && <p className="mt-1 line-clamp-1 text-sm text-[#ffe3a6]">{r.prize}</p>}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        {r.description && <p className="line-clamp-2 text-sm text-[#b9a998]">{r.description}</p>}
        <div className="mt-3 flex items-end justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-semibold"><CalendarDays size={16} className="text-[#f6b93b]" aria-hidden />{dateText(r.draw_at)}</p>
          <div className="text-right"><p className="text-xs text-[#b9a998]">Por número</p><p className="font-display text-3xl leading-none text-[#f6b93b]">{money(r.currency, r.price)}</p></div>
        </div>
        <div className="mt-4 flex items-center justify-between text-xs font-bold"><span>VENDIDO</span><span className="text-[#f6b93b]">{pct}%</span></div>
        <div className="progress-track mt-1.5"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
        <p className="mt-2 text-xs text-[#8d7f72]">{Number(r.sold || 0)} de {r.capacity ?? r.target ?? "∞"} números</p>
        <span className="btn btn-primary mt-4 w-full">Participar</span>
      </div>
    </Link>
  );
}
