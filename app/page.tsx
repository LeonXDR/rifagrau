"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Raffle = {
  id: string; title: string; description: string; prize: string; price: number; currency: string;
  sold: number; capacity: number | null; target: number | null; draw_at: string | null; image_url: string | null;
};

export default function Home() {
  const supabase = useMemo(() => createClient(), []);
  const [raffles, setRaffles] = useState<Raffle[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [user, setUser] = useState<any>(null);
  const [message, setMessage] = useState("");

  async function load() {
    if (!supabase) { setLoading(false); setMessage("Faltan las variables públicas de Supabase en Vercel."); return; }
    const [{ data }, { data: auth }] = await Promise.all([
      supabase.from("raffles").select("*").eq("status", "active").order("created_at", { ascending: false }),
      supabase.auth.getUser(),
    ]);
    setRaffles((data || []) as Raffle[]);
    setUser(auth.user);
    setLoading(false);
  }
  useEffect(() => { void load(); }, [supabase]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = raffles.filter((r) => `${r.title} ${r.description} ${r.prize}`.toLowerCase().includes(query.toLowerCase()));
  const percent = (r: Raffle) => { const cap = r.capacity ?? r.target; return cap ? Math.min(100, Math.round((Number(r.sold || 0) / cap) * 1000) / 10) : 0; };

  return (
    <main className="app-bg min-h-screen text-white">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#080D18]/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link href="/" className="text-xl font-black tracking-tight">RIFAS<span className="text-orange-400">GRAU</span></Link>
          <nav className="flex items-center gap-3 text-sm">
            <Link href="/account" className="text-slate-300">Mis tickets</Link>
            {user
              ? <button onClick={async () => { await supabase?.auth.signOut(); setUser(null); }} className="btn btn-ghost px-4 py-2">Salir</button>
              : <Link href="/login" className="btn btn-primary px-4 py-2">Entrar</Link>}
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-12">
        <p className="text-sm font-bold uppercase tracking-[.25em] text-orange-300">Rifas con actitud</p>
        <h1 className="mt-3 max-w-3xl text-4xl font-black leading-tight sm:text-6xl">Tu próxima historia <span className="orange-text">empieza aquí.</span></h1>
        <p className="mt-4 max-w-2xl text-slate-300">Explora las rifas publicadas, elige tus números y sigue tu compra en tiempo real.</p>
        <div className="mt-8 max-w-sm"><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar una rifa…" className="field" /></div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-24">
        <div className="mb-6 flex items-end justify-between"><h2 className="text-2xl font-black">Rifas disponibles</h2><button onClick={() => void load()} className="text-sm text-orange-300">Actualizar</button></div>
        {message && <p className="glass mb-4 rounded-2xl p-4 text-sm">{message}</p>}
        {loading && <p className="text-slate-400">Cargando rifas…</p>}
        {!loading && !raffles.length && !message && <div className="glass rounded-3xl p-6 text-slate-300">Todavía no hay rifas activas publicadas.</div>}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((r, i) => (
            <Link key={r.id} href={`/rifa/${r.id}`} className="raffle-card glass block overflow-hidden rounded-3xl">
              <div className={`raffle-visual visual-${i % 3}`}>
                {r.image_url ? <img src={r.image_url} alt={r.prize} className="h-52 w-full object-cover" /> : <span className="text-7xl">{["🏍️", "🎁", "🏆"][i % 3]}</span>}
                <span className="badge b-ok absolute left-3 top-3 backdrop-blur">● Venta activa</span>
              </div>
              <div className="p-5">
                <h3 className="text-xl font-black">{r.title}</h3>
                <p className="mt-1 text-sm text-slate-400">🏆 {r.prize}</p>
                <div className="mt-4 flex items-end justify-between">
                  <div><p className="text-xs text-slate-500">Sorteo</p><p className="text-sm font-bold">{r.draw_at ? new Date(r.draw_at).toLocaleDateString("es-VE", { day: "2-digit", month: "short", year: "numeric" }) : "Por anunciar"}</p></div>
                  <div className="text-right"><p className="text-xs text-slate-500">Por número</p><p className="text-xl font-black text-orange-300">{r.currency} {Number(r.price).toFixed(2)}</p></div>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"><div className="progress-fill h-full" style={{ width: `${percent(r)}%` }} /></div>
                <p className="mt-2 text-xs text-slate-400">{percent(r)}% vendido</p>
                <span className="btn btn-primary mt-4 w-full">Elegir números</span>
              </div>
            </Link>
          ))}
        </div>
      </section>
      <footer className="border-t border-white/10 px-4 py-8 pb-24 text-center text-xs text-slate-500">© {new Date().getFullYear()} RifasGrau. Participación sujeta a términos, edad mínima y leyes aplicables.</footer>
    </main>
  );
}
