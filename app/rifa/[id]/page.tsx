"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CalendarDays, ChevronLeft, Clock, Flame, Gift, Share2, Ticket } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { gallery, money, timeLeft } from "@/lib/raffle";
import { Logo } from "@/components/SiteHeader";

type Raffle = {
  id: string; title: string; description: string; prize: string; price: number; currency: string;
  sold: number; capacity: number | null; target: number | null; status: string; draw_at: string | null;
  image_url: string | null; image_urls?: string[] | null; number_digits: number; number_prefix: string;
};
type PaymentMethod = { id: string; country_name: string; name: string; currency: string; instructions: string; account_holder: string | null; account_details: Record<string, string> };
type Purchase = { first_name: string; qty: number };

const PACKS = [1, 3, 5, 10];

export default function RaffleDetail() {
  const { id } = useParams<{ id: string }>();
  const supabase = useMemo(() => createClient(), []);
  const [raffle, setRaffle] = useState<Raffle | null>(null);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [available, setAvailable] = useState<number[]>([]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [tick, setTick] = useState(0);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [methodId, setMethodId] = useState("");
  const [orderId, setOrderId] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [reference, setReference] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [shot, setShot] = useState(0);

  async function load() {
    if (!supabase) { setLoading(false); setMessage("Faltan las variables públicas de Supabase."); return; }
    const [{ data: r }, { data: auth }] = await Promise.all([
      supabase.from("raffles").select("*").eq("id", id).maybeSingle(),
      supabase.auth.getUser(),
    ]);
    setUser(auth.user);
    setRaffle((r as Raffle) || null);
    setLoading(false);
    if (!r) return;
    const [nums, live, pm] = await Promise.all([
      supabase.rpc("get_available_numbers", { p_raffle_id: id, p_limit: 250 }),
      supabase.rpc("recent_purchases", { p_raffle_id: id }),
      supabase.from("payment_methods").select("*").eq("is_active", true).eq("currency", (r as Raffle).currency),
    ]);
    if (nums.error) setMessage("No se pudieron cargar los números. Ejecuta las migraciones SQL.");
    setAvailable((nums.data || []).map((x: any) => Number(typeof x === "object" ? x.number_value ?? x : x)));
    setPurchases(((live.data as Purchase[]) || []).filter((p) => p.first_name));
    setMethods((pm.data || []) as PaymentMethod[]);
    setMethodId(pm.data?.[0]?.id || "");
  }
  useEffect(() => { void load(); }, [supabase, id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (purchases.length < 2) return;
    const t = setInterval(() => setTick((x) => x + 1), 3500);
    return () => clearInterval(t);
  }, [purchases.length]);

  const capacity = raffle ? raffle.capacity ?? raffle.target : null;
  const percent = raffle && capacity ? Math.min(100, Math.round((Number(raffle.sold || 0) / capacity) * 1000) / 10) : 0;
  const fmt = (n: number) => (raffle?.number_prefix || "") + String(n).padStart(raffle?.number_digits || 1, "0");
  const total = raffle ? chosen.length * Number(raffle.price) : 0;
  const live = purchases.length ? purchases[tick % purchases.length] : null;
  const method = methods.find((m) => m.id === methodId);

  function pickRandom(n: number) {
    const pool = [...available];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    if (pool.length < n) { setMessage(`Solo quedan ${pool.length} números disponibles en esta lista.`); }
    setChosen(pool.slice(0, n).sort((a, b) => a - b));
    document.getElementById("reservar")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  async function share() {
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title: raffle?.title, url });
      else { await navigator.clipboard.writeText(url); setMessage("Enlace copiado."); }
    } catch {}
  }
  async function reserve() {
    if (!supabase || !raffle) return;
    if (!user) { location.href = "/login"; return; }
    if (!chosen.length) { setMessage("Selecciona al menos un número."); return; }
    setBusy(true); setMessage("");
    const { data, error } = await supabase.rpc("reserve_raffle_numbers", { p_raffle_id: raffle.id, p_numbers: chosen });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setOrderId(String(data));
    setMessage("Números reservados temporalmente. Realiza el pago siguiendo las instrucciones y sube el comprobante.");
  }
  async function sendProof() {
    if (!supabase || !user || !orderId || !proof || !methodId) { setMessage("Selecciona un método de pago y una foto del comprobante."); return; }
    if (!["image/jpeg", "image/png", "image/webp"].includes(proof.type) || proof.size > 5 * 1024 * 1024) { setMessage("Usa una imagen JPG, PNG o WEBP de máximo 5 MB."); return; }
    setBusy(true);
    const path = `${user.id}/${orderId}/${Date.now()}-${proof.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const { error: up } = await supabase.storage.from("payment-proofs").upload(path, proof, { contentType: proof.type, upsert: false });
    if (up) { setBusy(false); setMessage(up.message); return; }
    const { error } = await supabase.rpc("submit_payment_proof", { p_order_id: orderId, p_proof_path: path, p_payment_method_id: methodId, p_reference: reference });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setDone(true);
    setMessage("Comprobante enviado. Tu participación queda pendiente de revisión. No envíes otro pago.");
  }

  if (loading) return <main className="app-bg grid min-h-screen place-items-center text-[#b9a998]">Cargando…</main>;
  if (!raffle) return <main className="app-bg grid min-h-screen place-items-center px-4 text-center text-white"><div><p className="text-xl font-black">Esta rifa no está disponible.</p><p className="mt-2 text-sm text-[#b9a998]">{message}</p><Link href="/" className="btn btn-primary mt-5">Ver rifas</Link></div></main>;

  const photos = gallery(raffle);
  const current = photos[Math.min(shot, Math.max(photos.length - 1, 0))];
  const soldOut = percent >= 100;
  return (
    <main className="app-bg min-h-screen pb-32 text-[#fff3dc]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#090504]/85 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
          <Link href="/" className="inline-flex items-center gap-1 text-sm font-bold text-[#f6b93b]"><ChevronLeft size={18} aria-hidden /> Inicio</Link>
          <Logo className="!text-2xl" />
          <Link href="/account" className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-3 py-1.5 text-sm font-bold"><Ticket size={16} aria-hidden /> Tickets</Link>
        </div>
      </header>
      <div className="mx-auto max-w-xl px-4 pt-4">
        <section className="panel-gold overflow-hidden rounded-[28px]">
          <div className="poster aspect-[4/3] sm:aspect-[16/11]">
            {current ? <img src={current} alt={raffle.prize || raffle.title} className="absolute inset-0 h-full w-full object-cover" />
              : <div className="absolute inset-0 grid place-items-center text-[#f6b93b]/70"><Gift size={80} aria-hidden /></div>}
            <div className="absolute inset-x-3 bottom-3 z-10 flex items-center gap-2 rounded-full border border-white/15 bg-black/65 px-4 py-2 text-xs font-bold backdrop-blur">
              {live ? <span key={tick}><span className="live-dot mr-2" />EN VIVO · {live.first_name} compró {live.qty} boleto{Number(live.qty) === 1 ? "" : "s"}</span>
                : <span><span className="live-dot mr-2" />Venta activa</span>}
            </div>
          </div>
          {photos.length > 1 && <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pt-3">
            {photos.map((u, i) => <button key={u} onClick={() => setShot(i)} aria-label={`Ver foto ${i + 1}`} className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 ${i === shot ? "border-[#f6b93b]" : "border-transparent opacity-70"}`}><img src={u} alt="" className="h-full w-full object-cover" /></button>)}
          </div>}
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div><h1 className="font-display text-4xl leading-[.95] text-white">{raffle.title}</h1>
                {raffle.prize && <p className="mt-2 text-sm text-[#ffe3a6]">{raffle.prize}</p>}</div>
              <button onClick={() => void share()} aria-label="Compartir" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/20"><Share2 size={18} aria-hidden /></button>
            </div>
            {raffle.description && <p className="mt-3 text-sm text-[#b9a998]">{raffle.description}</p>}

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-black/35 p-4"><p className="flex items-center gap-1.5 text-xs text-[#b9a998]"><CalendarDays size={14} aria-hidden /> Sorteo</p>
                <p className="mt-1 text-sm font-bold">{raffle.draw_at ? new Date(raffle.draw_at).toLocaleString("es-VE", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "Por anunciar"}</p>
                <p className="mt-1 flex items-center gap-1 text-xs text-[#f6b93b]"><Clock size={12} aria-hidden /> {timeLeft(raffle.draw_at)}</p></div>
              <div className="rounded-2xl bg-black/35 p-4 text-right"><p className="text-xs text-[#b9a998]">Por número</p><p className="font-display text-4xl leading-none text-[#f6b93b]">{money(raffle.currency, Number(raffle.price))}</p></div>
            </div>

            <div className="mt-5 flex items-center justify-between text-xs font-bold">
              <span className={`badge ${soldOut ? "b-off" : "b-gold"}`}>{soldOut ? "Agotada" : "¡Venta activa!"}</span>
              <span>VENDIDO <span className="text-[#f6b93b]">{percent}%</span></span>
            </div>
            <div className="progress-track mt-2"><div className="progress-fill" style={{ width: `${percent}%` }} /></div>
            <p className="mt-3 text-xs text-[#8d7f72]">EVENTO #RG-{raffle.id.slice(0, 8).toUpperCase()}</p>
          </div>
        </section>

        {!orderId && <section id="reservar" className="mt-6">
          <h2 className="font-display text-3xl">Elige tu paquete</h2>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {PACKS.map((n) => <button key={n} onClick={() => pickRandom(n)} disabled={!available.length}
              className={`pack ${chosen.length === n ? "pack-on" : ""} ${n === 5 ? "pack-hot" : ""}`}>
              {n === 5 && <span className="absolute -top-2.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-r from-[#ff5a1f] to-[#ff8a00] px-2.5 py-0.5 text-[10px] font-black text-white"><Flame size={11} aria-hidden /> POPULAR</span>}
              <span className="font-display block text-4xl leading-none">{n}</span>
              <span className="block text-[11px] font-bold opacity-80">{n === 1 ? "BOLETO" : "BOLETOS"}</span>
              <span className={`mt-1 block text-[11px] font-bold ${chosen.length === n ? "" : "text-[#f6b93b]"}`}>{money(raffle.currency, n * Number(raffle.price))}</span>
            </button>)}
          </div>
          <p className="mt-2 text-xs text-[#b9a998]">Los paquetes eligen números al azar. O escoge los tuyos abajo (máx. 20).</p>

          <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-6">
            {available.map((n) => <button key={n} onClick={() => setChosen((o) => o.includes(n) ? o.filter((x) => x !== n) : o.length >= 20 ? o : [...o, n])}
              aria-pressed={chosen.includes(n)}
              className={`rounded-xl border py-2 text-sm font-bold transition ${chosen.includes(n) ? "border-transparent bg-gradient-to-b from-[#ffa31a] to-[#ff7a00] text-[#1a0c03]" : "border-white/10 bg-white/5 hover:border-[#f6b93b]/60"}`}>{fmt(n)}</button>)}
          </div>
          {!available.length && <p className="mt-3 rounded-2xl bg-white/5 p-4 text-sm text-[#d9c9b6]">No hay números disponibles por ahora.</p>}
        </section>}

        {orderId && <section className="panel-gold mt-6 rounded-3xl p-5">
          {!done && <>
            <p className="rounded-2xl border border-amber-300/25 bg-amber-300/10 p-3 text-sm text-amber-100">Reserva creada. Expira según el tiempo configurado. El pago todavía no está confirmado.</p>
            <label className="mt-4 block text-sm font-bold">Método de pago
              <select value={methodId} onChange={(e) => setMethodId(e.target.value)} className="field mt-2">{methods.map((m) => <option key={m.id} value={m.id}>{m.country_name} · {m.name}</option>)}</select></label>
            {!methods.length && <p className="mt-2 text-sm text-[#b9a998]">Todavía no hay métodos de pago activos para {raffle.currency}.</p>}
            {method && <div className="mt-3 rounded-2xl bg-black/35 p-4 text-sm text-[#d9c9b6]"><b>{method.account_holder}</b><p className="mt-1">{method.instructions}</p>
              <div className="mt-2 space-y-1 text-xs">{Object.entries(method.account_details || {}).map(([k, v]) => <p key={k}><span className="text-[#8d7f72]">{k}:</span> <b className="text-white">{v}</b></p>)}</div></div>}
            <p className="mt-3 text-sm">Total a pagar: <b className="text-[#f6b93b]">{total ? money(raffle.currency, total) : "—"}</b></p>
            <label className="mt-4 block text-sm font-bold">Referencia de pago (opcional)<input value={reference} onChange={(e) => setReference(e.target.value)} className="field mt-2" /></label>
            <label className="mt-4 block text-sm font-bold">Foto del comprobante<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setProof(e.target.files?.[0] || null)} className="mt-2 block w-full text-sm text-[#d9c9b6]" /></label>
            <button disabled={busy} onClick={() => void sendProof()} className="btn btn-primary mt-5 w-full py-3">{busy ? "Enviando…" : "Enviar comprobante"}</button>
          </>}
          {done && <div className="text-center"><p className="text-4xl">✅</p><p className="mt-2 font-black">¡Comprobante enviado!</p><Link href="/account" className="btn btn-ghost mt-4">Ver mis tickets</Link></div>}
        </section>}

        {message && <p className="glass mt-4 rounded-2xl p-3 text-sm">{message}</p>}
      </div>

      {!orderId && <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#f6b93b]/25 bg-[#0d0604]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="flex-1"><p className="text-xs font-bold text-[#b9a998]">{chosen.length} {chosen.length === 1 ? "NÚMERO" : "NÚMEROS"}</p><p className="font-display text-3xl leading-none text-[#f6b93b]">{money(raffle.currency, total)}</p></div>
          <button disabled={busy || soldOut} onClick={() => void reserve()} className="btn btn-primary px-7 py-3.5 text-base">{busy ? "Procesando…" : user ? (chosen.length ? `Reservar ${chosen.length}` : "Reservar") : "Inicia sesión"}</button>
        </div>
      </div>}
    </main>
  );
}
