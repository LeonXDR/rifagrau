"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Clock, Search, Trophy, UserPlus, Hash, Wallet, BadgeCheck, CalendarDays } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { type Raffle, dateText, gallery, money, percentOf, timeLeft } from "@/lib/raffle";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import RaffleCard from "@/components/RaffleCard";

const STEPS = [
  { icon: UserPlus, t: "Crea tu cuenta", d: "Regístrate con tus datos reales: nombre, correo y teléfono." },
  { icon: Hash, t: "Elige tus números", d: "Escoge un paquete al azar o selecciona los números que quieras." },
  { icon: Wallet, t: "Paga y sube tu comprobante", d: "Paga con el método disponible y envía la foto del comprobante." },
  { icon: BadgeCheck, t: "Espera la verificación", d: "Un administrador revisa tu pago y confirma tu participación." },
];

export default function Home() {
  const supabase = useMemo(() => createClient(), []);
  const [raffles, setRaffles] = useState<Raffle[]>([]);
  const [winners, setWinners] = useState<Raffle[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    if (!supabase) { setLoading(false); setMessage("Faltan las variables públicas de Supabase en Vercel."); return; }
    const { data } = await supabase.from("raffles").select("*").eq("status", "active").order("created_at", { ascending: false });
    setRaffles((data || []) as Raffle[]);
    // Ganadores: solo aparecen si ejecutaste la migración v7 (columnas winner_* y lectura pública de rifas finalizadas)
    const w = await supabase.from("raffles").select("*").eq("status", "finished").not("winner_name", "is", null).order("draw_at", { ascending: false }).limit(6);
    setWinners(w.error ? [] : ((w.data || []) as Raffle[]));
    setLoading(false);
  }
  useEffect(() => { void load(); }, [supabase]); // eslint-disable-line react-hooks/exhaustive-deps

  const q = query.trim().toLowerCase();
  const filtered = raffles.filter((r) => `${r.title} ${r.description} ${r.prize}`.toLowerCase().includes(q));
  const featured = raffles.find((r) => percentOf(r) < 100) || raffles[0];
  const popular = [...raffles].filter((r) => Number(r.sold) > 0).sort((a, b) => percentOf(b) - percentOf(a)).slice(0, 3);
  const ending = raffles.filter((r) => r.draw_at && new Date(r.draw_at).getTime() > Date.now()).sort((a, b) => +new Date(a.draw_at!) - +new Date(b.draw_at!)).slice(0, 3);
  const showExtras = raffles.length >= 4;

  return (
    <main className="app-bg min-h-screen text-[#fff3dc]">
      <SiteHeader />

      {/* Sección principal destacada */}
      <section className="mx-auto max-w-6xl px-4 pt-5">
        {featured ? <FeaturedHero r={featured} /> : (
          <div className="panel-gold rounded-[28px] px-6 py-14 text-center">
            <h1 className="font-display text-5xl leading-[.95] sm:text-7xl">Tu próxima historia <span className="text-[#f6b93b]">empieza aquí.</span></h1>
            <p className="mx-auto mt-4 max-w-xl text-[#b9a998]">{loading ? "Cargando rifas…" : "Todavía no hay rifas activas. Vuelve pronto: las nuevas rifas aparecerán en esta página."}</p>
          </div>
        )}
      </section>

      {/* Rifas disponibles */}
      <section id="rifas" className="mx-auto max-w-6xl px-4 pt-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-4xl sm:text-5xl">Rifas disponibles</h2>
            <p className="mt-1 text-sm text-[#b9a998]">Elige una rifa, escoge tus números y paga en minutos.</p>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <label className="relative flex-1 sm:w-72"><Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8d7f72]" aria-hidden />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar una rifa" aria-label="Buscar una rifa" className="field pl-10" /></label>
            <button onClick={() => void load()} className="btn btn-ghost px-4">Actualizar</button>
          </div>
        </div>
        {message && <p className="glass mt-5 rounded-2xl p-4 text-sm">{message}</p>}
        {loading && <p className="mt-6 text-[#b9a998]">Cargando rifas…</p>}
        {!loading && !raffles.length && !message && <div className="glass mt-6 rounded-3xl p-6 text-[#b9a998]">Todavía no hay rifas activas publicadas.</div>}
        {!!raffles.length && !filtered.length && <p className="mt-6 text-[#b9a998]">Ninguna rifa coincide con «{query}».</p>}
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((r) => <RaffleCard key={r.id} r={r} hot={popular[0]?.id === r.id && showExtras} />)}
        </div>
      </section>

      {showExtras && !!popular.length && <section className="mx-auto max-w-6xl px-4 pt-14">
        <h2 className="font-display text-4xl sm:text-5xl">Rifas populares</h2>
        <p className="mt-1 text-sm text-[#b9a998]">Las que más números han vendido.</p>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{popular.map((r) => <RaffleCard key={r.id} r={r} hot />)}</div>
      </section>}

      {showExtras && !!ending.length && <section className="mx-auto max-w-6xl px-4 pt-14">
        <h2 className="font-display text-4xl sm:text-5xl">Próximas a finalizar</h2>
        <p className="mt-1 text-sm text-[#b9a998]">Se sortean pronto, no te quedes sin tus números.</p>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{ending.map((r) => <RaffleCard key={r.id} r={r} />)}</div>
      </section>}

      {/* Ganadores */}
      <section className="mx-auto max-w-6xl px-4 pt-14">
        <h2 className="font-display text-4xl sm:text-5xl">Ganadores</h2>
        {winners.length ? <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {winners.map((w) => <article key={w.id} className="panel-gold flex items-center gap-4 rounded-3xl p-4">
            <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-[#f6b93b]/15 text-[#f6b93b]">
              {gallery(w)[0] ? <img src={gallery(w)[0]} alt={w.title} className="h-full w-full object-cover" /> : <Trophy size={28} aria-hidden />}
            </div>
            <div className="min-w-0"><p className="truncate font-bold">{w.winner_name}</p><p className="truncate text-sm text-[#b9a998]">{w.title}{w.winner_number != null ? ` · Nº ${w.winner_number}` : ""}</p><p className="text-xs text-[#8d7f72]">{dateText(w.draw_at)}</p></div>
          </article>)}
        </div> : <div className="glass mt-6 flex items-center gap-4 rounded-3xl p-5 text-[#b9a998]"><Trophy className="shrink-0 text-[#f6b93b]" aria-hidden /><p className="text-sm">Aquí se publicarán los ganadores de cada sorteo una vez que finalice.</p></div>}
      </section>

      {/* Cómo participar */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-14">
        <h2 className="font-display text-4xl sm:text-5xl">Cómo participar</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => <li key={s.t} className="glass rounded-3xl p-5">
            <div className="flex items-center justify-between"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#f6b93b]/15 text-[#f6b93b]"><s.icon size={22} aria-hidden /></span><span className="font-display text-4xl text-white/20">{i + 1}</span></div>
            <h3 className="mt-4 font-bold">{s.t}</h3><p className="mt-1 text-sm text-[#b9a998]">{s.d}</p>
          </li>)}
        </ol>
      </section>

      <SiteFooter />
    </main>
  );
}

function FeaturedHero({ r }: { r: Raffle }) {
  const img = gallery(r)[0];
  const pct = percentOf(r);
  return (
    <div className="panel-gold overflow-hidden rounded-[28px]">
      <div className="poster min-h-[320px] sm:min-h-[420px]">
        {img && <img src={img} alt={r.title} className="absolute inset-0 h-full w-full object-cover" />}
        <div className="absolute inset-0 z-[1] bg-gradient-to-r from-[#090504]/85 via-[#090504]/30 to-transparent" />
        <div className="relative z-10 flex h-full min-h-[320px] flex-col justify-end p-5 sm:min-h-[420px] sm:max-w-2xl sm:p-9">
          <span className="badge b-ok w-fit backdrop-blur"><span className="live-dot" /> Venta activa</span>
          <h1 className="font-display mt-3 text-5xl leading-[.92] text-white drop-shadow sm:text-7xl">{r.title}</h1>
          {r.prize && <p className="mt-2 text-lg text-[#ffe3a6]">{r.prize}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-semibold">
            <span className="inline-flex items-center gap-2"><CalendarDays size={18} className="text-[#f6b93b]" aria-hidden />{dateText(r.draw_at, true)}</span>
            <span className="inline-flex items-center gap-2"><Clock size={18} className="text-[#f6b93b]" aria-hidden />{timeLeft(r.draw_at)}</span>
          </div>
          <div className="mt-4 flex items-end gap-3"><span className="font-display text-5xl leading-none text-[#f6b93b]">{money(r.currency, r.price)}</span><span className="pb-1 text-sm text-[#b9a998]">por número</span></div>
          <div className="mt-4 max-w-md"><div className="flex justify-between text-xs font-bold"><span>VENDIDO</span><span className="text-[#f6b93b]">{pct}%</span></div><div className="progress-track mt-1.5"><div className="progress-fill" style={{ width: `${pct}%` }} /></div></div>
          <div className="mt-5 flex flex-wrap gap-3"><Link href={`/rifa/${r.id}`} className="btn btn-primary px-8 py-3.5 text-base">Participar ahora</Link><a href="#rifas" className="btn btn-ghost px-6 py-3.5">Ver todas las rifas</a></div>
        </div>
      </div>
    </div>
  );
}
