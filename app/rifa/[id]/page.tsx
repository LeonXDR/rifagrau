"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Raffle = {
  id: string; title: string; description: string; prize: string; price: number; currency: string;
  sold: number; capacity: number | null; target: number | null; status: string; draw_at: string | null;
  image_url: string | null; number_digits: number; number_prefix: string;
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

  if (loading) return <main className="app-bg grid min-h-screen place-items-center text-slate-300">Cargando…</main>;
  if (!raffle) return <main className="app-bg grid min-h-screen place-items-center px-4 text-center text-white"><div><p className="text-xl font-black">Esta rifa no está disponible.</p><p className="mt-2 text-sm text-slate-400">{message}</p><Link href="/" className="btn btn-primary mt-5">Ver rifas</Link></div></main>;

  const when = raffle.draw_at ? new Date(raffle.draw_at) : null;
  return (
    <main className="app-bg min-h-screen pb-32 text-white">
      <div className="mx-auto max-w-xl px-4 pt-4">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-sm text-violet-300">← Inicio</Link>
          <Link href="/account" className="text-sm text-slate-300">Mis tickets</Link>
        </div>

        <section className="glass mt-4 overflow-hidden rounded-3xl">
          <div className="relative grid h-60 place-items-center bg-gradient-to-br from-violet-500/30 via-pink-500/20 to-orange-400/30 text-7xl">
            {raffle.image_url ? <img src={raffle.image_url} alt={raffle.prize} className="h-full w-full object-cover" /> : "🎁"}
            <div className="absolute inset-x-3 bottom-3 rounded-full border border-white/15 bg-black/55 px-4 py-2 text-xs font-bold backdrop-blur">
              {live ? <span key={tick}><span className="mr-2 text-emerald-400">● EN VIVO</span>{live.first_name} compró {live.qty} boleto{Number(live.qty) === 1 ? "" : "s"}</span>
                : <span><span className="mr-2 text-emerald-400">●</span>Venta activa</span>}
            </div>
          </div>
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div><h1 className="text-2xl font-black leading-tight">{raffle.title}</h1>
                <p className="mt-1 text-sm text-slate-300">🏆 {raffle.prize}</p></div>
              <button onClick={() => void share()} aria-label="Compartir" className="btn btn-ghost px-3 py-2">↗</button>
            </div>
            {raffle.description && <p className="mt-3 text-sm text-slate-400">{raffle.description}</p>}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-black/25 p-4">
              <div>
                <p className="text-xs text-slate-400">Sorteo</p>
                <p className="text-sm font-bold">{when ? when.toLocaleString("es-VE", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "Por anunciar"}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-400">Por número</p>
                <p className="text-2xl font-black text-orange-300">{raffle.currency} {Number(raffle.price).toFixed(2)}</p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between text-xs font-bold">
              <span className="badge b-ok">{percent >= 100 ? "Agotada" : "¡Venta activa!"}</span>
              <span className="text-slate-300">{percent}% vendido</span>
            </div>
            <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/10"><div className="progress-fill h-full rounded-full" style={{ width: `${percent}%` }} /></div>
            <p className="mt-3 text-xs text-slate-500">EVENTO #RG-{raffle.id.slice(0, 8).toUpperCase()}</p>
          </div>
        </section>

        {!orderId && <section id="reservar" className="mt-5">
          <h2 className="text-lg font-black">Elige tu paquete</h2>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {PACKS.map((n) => <button key={n} onClick={() => pickRandom(n)} disabled={!available.length}
              className={`relative rounded-2xl border p-3 text-center transition ${chosen.length === n ? "border-orange-300 bg-orange-400/15" : "border-white/10 bg-white/5"} ${n === 5 ? "border-pink-400/60" : ""}`}>
              {n === 5 && <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-pink-500 to-orange-400 px-2 text-[10px] font-black text-white">🔥 POPULAR</span>}
              <span className="block text-2xl font-black">{n}</span>
              <span className="block text-[11px] text-slate-400">{raffle.currency} {(n * Number(raffle.price)).toFixed(2)}</span>
            </button>)}
          </div>
          <p className="mt-2 text-xs text-slate-400">Los paquetes eligen números al azar. O escoge los tuyos abajo (máx. 20).</p>

          <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-6">
            {available.map((n) => <button key={n} onClick={() => setChosen((o) => o.includes(n) ? o.filter((x) => x !== n) : o.length >= 20 ? o : [...o, n])}
              className={`rounded-xl border py-2 text-sm font-bold ${chosen.includes(n) ? "border-orange-300 bg-orange-400 text-slate-950" : "border-white/10 bg-white/5"}`}>{fmt(n)}</button>)}
          </div>
          {!available.length && <p className="mt-3 rounded-2xl bg-white/5 p-4 text-sm text-slate-300">No hay números disponibles por ahora.</p>}
        </section>}

        {orderId && <section className="glass mt-5 rounded-3xl p-5">
          {!done && <>
            <p className="rounded-2xl border border-amber-300/20 bg-amber-300/10 p-3 text-sm text-amber-100">Reserva creada. Expira según el tiempo configurado. El pago todavía no está confirmado.</p>
            <label className="mt-4 block text-sm font-bold">Método de pago
              <select value={methodId} onChange={(e) => setMethodId(e.target.value)} className="field mt-2">{methods.map((m) => <option key={m.id} value={m.id}>{m.country_name} · {m.name}</option>)}</select></label>
            {!methods.length && <p className="mt-2 text-sm text-slate-400">Todavía no hay métodos de pago activos para {raffle.currency}.</p>}
            {method && <div className="mt-3 rounded-2xl bg-black/25 p-4 text-sm text-slate-300"><b>{method.account_holder}</b><p className="mt-1">{method.instructions}</p>
              <div className="mt-2 space-y-1 text-xs">{Object.entries(method.account_details || {}).map(([k, v]) => <p key={k}><span className="text-slate-500">{k}:</span> <b className="text-slate-100">{v}</b></p>)}</div></div>}
            <p className="mt-3 text-sm">Total a pagar: <b className="text-orange-300">{raffle.currency} {total ? total.toFixed(2) : "—"}</b></p>
            <label className="mt-4 block text-sm font-bold">Referencia de pago (opcional)<input value={reference} onChange={(e) => setReference(e.target.value)} className="field mt-2" /></label>
            <label className="mt-4 block text-sm font-bold">Foto del comprobante<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setProof(e.target.files?.[0] || null)} className="mt-2 block w-full text-sm text-slate-300 file:mr-3 file:rounded-full file:border-0 file:bg-violet-500/30 file:px-4 file:py-2 file:text-violet-100" /></label>
            <button disabled={busy} onClick={() => void sendProof()} className="btn btn-primary mt-5 w-full py-3">{busy ? "Enviando…" : "Enviar comprobante"}</button>
          </>}
          {done && <div className="text-center"><p className="text-4xl">✅</p><p className="mt-2 font-black">¡Comprobante enviado!</p><Link href="/account" className="btn btn-ghost mt-4">Ver mis tickets</Link></div>}
        </section>}

        {message && <p className="glass mt-4 rounded-2xl p-3 text-sm text-slate-200">{message}</p>}
      </div>

      {!orderId && <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#080D18]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="flex-1 text-sm"><b>{chosen.length}</b> número{chosen.length === 1 ? "" : "s"}<br /><span className="font-black text-orange-300">{raffle.currency} {total.toFixed(2)}</span></div>
          <button disabled={busy || percent >= 100} onClick={() => void reserve()} className="btn btn-primary px-6 py-3">{busy ? "Procesando…" : user ? "Reservar" : "Inicia sesión"}</button>
        </div>
      </div>}
    </main>
  );
}
