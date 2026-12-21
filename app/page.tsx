"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Raffle = {
  id: string; title: string; description: string; prize: string; price: number;
  currency: string; sold: number; capacity: number | null; target: number | null;
  status: string; draw_at: string | null; image_url: string | null;
  number_start: number; number_end: number | null; number_digits: number; number_prefix: string;
};
type PaymentMethod = { id: string; country_name: string; name: string; currency: string; instructions: string; account_holder: string | null; account_details: Record<string,string> };

export default function Home() {
  const supabase = useMemo(() => createClient(), []);
  const [raffles, setRaffles] = useState<Raffle[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [user, setUser] = useState<any>(null);
  const [selected, setSelected] = useState<Raffle | null>(null);
  const [available, setAvailable] = useState<number[]>([]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [methodId, setMethodId] = useState("");
  const [orderId, setOrderId] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function load() {
    if (!supabase) { setLoading(false); setMessage("Faltan las variables públicas de Supabase en Vercel."); return; }
    const [{data}, {data: auth}] = await Promise.all([
      supabase.from("raffles").select("*").eq("status","active").order("created_at",{ascending:false}),
      supabase.auth.getUser()
    ]);
    setRaffles((data || []) as Raffle[]);
    setUser(auth.user);
    setLoading(false);
  }
  useEffect(() => { void load(); }, [supabase]);

  async function openRaffle(r: Raffle) {
    if (!supabase) return;
    setSelected(r); setChosen([]); setOrderId(""); setProof(null); setMessage("Cargando números disponibles…");
    const {data, error} = await supabase.rpc("get_available_numbers", {p_raffle_id:r.id, p_limit:250});
    if (error) { setMessage("No se pudieron cargar los números. Ejecuta la migración SQL de la actualización."); return; }
    setAvailable((data || []).map((x:any) => Number(typeof x === "object" ? x.number_value ?? x : x)));
    const {data: pm} = await supabase.from("payment_methods").select("*").eq("is_active",true).eq("currency",r.currency);
    setMethods((pm || []) as PaymentMethod[]);
    setMethodId(pm?.[0]?.id || "");
    setMessage("");
  }
  async function reserve() {
    if (!supabase || !selected || !user) { location.href="/login"; return; }
    if (!chosen.length) { setMessage("Selecciona al menos un número."); return; }
    setBusy(true); setMessage("");
    const {data,error} = await supabase.rpc("reserve_raffle_numbers",{p_raffle_id:selected.id,p_numbers:chosen});
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setOrderId(String(data)); setMessage("Números reservados temporalmente. Realiza el pago siguiendo las instrucciones y sube el comprobante.");
  }
  async function sendProof() {
    if (!supabase || !selected || !user || !orderId || !proof || !methodId) {
      setMessage("Selecciona un método de pago y una foto del comprobante."); return;
    }
    if (!["image/jpeg","image/png","image/webp"].includes(proof.type) || proof.size > 5*1024*1024) {
      setMessage("Usa una imagen JPG, PNG o WEBP de máximo 5 MB."); return;
    }
    setBusy(true);
    const path = `${user.id}/${orderId}/${Date.now()}-${proof.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
    const {error: uploadError} = await supabase.storage.from("payment-proofs").upload(path,proof,{contentType:proof.type,upsert:false});
    if (uploadError) { setBusy(false); setMessage(uploadError.message); return; }
    const {error} = await supabase.rpc("submit_payment_proof",{p_order_id:orderId,p_proof_path:path,p_payment_method_id:methodId,p_reference:reference});
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setMessage("Comprobante enviado. Tu participación queda pendiente de revisión administrativa. No envíes otro pago.");
  }
  const filtered = raffles.filter(r => `${r.title} ${r.description} ${r.prize}`.toLowerCase().includes(query.toLowerCase()));
  const percent = (r:Raffle) => { const cap=r.capacity ?? r.target; return cap ? Math.min(100,Math.round(Number(r.sold||0)/cap*100)) : 0; };
  return <main className="min-h-screen bg-[#080D18] text-white">
    <header className="sticky top-0 z-20 border-b border-white/10 bg-[#080D18]/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
        <Link href="/" className="text-xl font-black tracking-tight">RIFAS<span className="text-orange-400">GRAU</span></Link>
        <nav className="flex items-center gap-3 text-sm"><Link href="/account" className="text-slate-300">Mis tickets</Link>{user ? <button onClick={async()=>{await supabase?.auth.signOut();setUser(null)}} className="rounded-lg border border-white/20 px-3 py-2">Salir</button> : <Link href="/login" className="rounded-lg bg-orange-400 px-3 py-2 font-bold text-slate-950">Entrar</Link>}</nav>
      </div>
    </header>
    <section className="mx-auto max-w-7xl px-4 py-14">
      <p className="text-sm font-bold uppercase tracking-[.25em] text-orange-300">Rifas con actitud</p>
      <h1 className="mt-3 max-w-3xl text-4xl font-black leading-tight sm:text-6xl">Tu próxima historia <span className="text-orange-400">empieza aquí.</span></h1>
      <p className="mt-4 max-w-2xl text-slate-300">Explora las rifas publicadas, revisa sus condiciones y selecciona tus números.</p>
      <div className="mt-8 max-w-sm"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar una rifa…" className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 outline-none focus:border-orange-400"/></div>
    </section>
    <section className="mx-auto max-w-7xl px-4 pb-20">
      <div className="mb-6 flex items-end justify-between"><h2 className="text-2xl font-black">Rifas disponibles</h2><button onClick={()=>void load()} className="text-sm text-orange-300">Actualizar</button></div>
      {loading && <p className="text-slate-400">Cargando rifas…</p>}
      {!loading && !raffles.length && <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-slate-300">Todavía no hay rifas activas publicadas. El administrador debe crear y activar una rifa.</div>}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{filtered.map((r,i)=><article key={r.id} className="overflow-hidden rounded-2xl border border-white/10 bg-[#101b30]">
        <div className="grid min-h-44 place-items-center bg-gradient-to-br from-[#263b56] to-[#101b30] text-7xl">{r.image_url ? <img src={r.image_url} alt={r.prize} className="h-48 w-full object-cover"/> : ["🏍️","🎁","🏆"][i%3]}</div>
        <div className="p-5"><p className="text-xs font-bold uppercase tracking-widest text-emerald-300">● Activa</p><h3 className="mt-2 text-xl font-black">{r.title}</h3><p className="mt-2 min-h-10 text-sm text-slate-400">{r.description}</p>
          <div className="mt-5 flex justify-between"><div><p className="text-xs text-slate-500">Premio</p><p className="font-bold">{r.prize}</p></div><div className="text-right"><p className="text-xs text-slate-500">Por número</p><p className="text-xl font-black text-orange-300">{r.currency} {Number(r.price).toFixed(2)}</p></div></div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-orange-400" style={{width:`${percent(r)}%`}}/></div><p className="mt-2 text-xs text-slate-400">{percent(r)}% vendido · {Number(r.sold||0)} confirmados</p>
          <button onClick={()=>void openRaffle(r)} className="mt-5 w-full rounded-xl bg-orange-400 py-3 font-black text-slate-950">Elegir números</button>
        </div></article>)}</div>
    </section>
    {selected && <div className="fixed inset-0 z-40 overflow-y-auto bg-black/80 p-3 sm:p-8"><div className="mx-auto my-5 max-w-2xl rounded-2xl border border-white/10 bg-[#101b30] p-5 sm:p-7">
      <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-orange-300">Participar</p><h2 className="mt-1 text-2xl font-black">{selected.title}</h2><p className="mt-1 text-sm text-slate-400">{selected.currency} {Number(selected.price).toFixed(2)} por número</p></div><button onClick={()=>setSelected(null)} className="rounded-lg border border-white/20 px-3 py-2">Cerrar</button></div>
      {!orderId && <><p className="mt-5 text-sm text-slate-300">Selecciona los números disponibles (máximo 20 por reserva).</p><div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-8">{available.map(n=><button key={n} onClick={()=>setChosen(old=>old.includes(n)?old.filter(x=>x!==n):old.length>=20?old:[...old,n])} className={`rounded-lg border py-2 text-sm font-bold ${chosen.includes(n)?"border-orange-300 bg-orange-400 text-slate-950":"border-white/10 bg-white/5"}`}>{String(n).padStart(selected.number_digits||1,"0")}</button>)}</div><p className="mt-4 text-sm">Elegidos: <b>{chosen.length}</b> · Total: <b>{selected.currency} {(chosen.length*Number(selected.price)).toFixed(2)}</b></p><button disabled={busy} onClick={()=>void reserve()} className="mt-4 w-full rounded-xl bg-orange-400 py-3 font-black text-slate-950 disabled:opacity-50">{busy?"Procesando…":user?"Reservar números":"Inicia sesión para reservar"}</button></>}
      {orderId && <div className="mt-5"><p className="rounded-xl border border-amber-300/20 bg-amber-300/10 p-3 text-sm text-amber-100">Reserva creada. La reserva expira según el tiempo configurado. El pago todavía no está confirmado.</p>
        <label className="mt-4 block text-sm font-bold">Método de pago<select value={methodId} onChange={e=>setMethodId(e.target.value)} className="mt-2 w-full rounded-lg border border-white/15 bg-[#080D18] p-3">{methods.map(m=><option key={m.id} value={m.id}>{m.country_name} · {m.name}</option>)}</select></label>
        {methods.find(m=>m.id===methodId) && <div className="mt-3 rounded-xl bg-white/5 p-4 text-sm text-slate-300"><b>{methods.find(m=>m.id===methodId)?.account_holder}</b><p className="mt-1">{methods.find(m=>m.id===methodId)?.instructions}</p><pre className="mt-2 whitespace-pre-wrap text-xs">{JSON.stringify(methods.find(m=>m.id===methodId)?.account_details,null,2)}</pre></div>}
        <label className="mt-4 block text-sm font-bold">Referencia de pago (opcional)<input value={reference} onChange={e=>setReference(e.target.value)} className="mt-2 w-full rounded-lg border border-white/15 bg-[#080D18] p-3"/></label>
        <label className="mt-4 block text-sm font-bold">Foto del comprobante<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setProof(e.target.files?.[0]||null)} className="mt-2 block w-full text-sm text-slate-300"/></label>
        <button disabled={busy} onClick={()=>void sendProof()} className="mt-4 w-full rounded-xl bg-orange-400 py-3 font-black text-slate-950 disabled:opacity-50">{busy?"Enviando…":"Enviar comprobante"}</button>
      </div>}
      {message && <p className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-slate-200">{message}</p>}
    </div></div>}
    <footer className="border-t border-white/10 px-4 py-8 text-center text-xs text-slate-500">© {new Date().getFullYear()} RifasGrau. Participación sujeta a términos, edad mínima y leyes aplicables.</footer>
  </main>;
}
