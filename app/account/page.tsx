"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {createClient} from "@/lib/supabase/client";
export default function Account(){
 const [rows,setRows]=useState<any[]>([]);const [message,setMessage]=useState("Cargando…");
 useEffect(()=>{const s=createClient();if(!s){setMessage("Supabase no está configurado.");return;}
 (async()=>{const {data:{user}}=await s.auth.getUser();if(!user){location.href="/login";return;}
 const {data,error}=await s.from("orders").select("id,status,subtotal,currency,created_at,raffles(title),raffle_numbers(number_value,status)").eq("user_id",user.id).order("created_at",{ascending:false});
 if(error)setMessage(error.message);else{setRows(data||[]);setMessage(data?.length?"":"Todavía no tienes participaciones.");}})();},[]);
 return <main className="min-h-screen bg-[#080D18] px-4 py-8 text-white"><div className="mx-auto max-w-4xl"><Link href="/" className="text-sm text-orange-300">← Inicio</Link><h1 className="mt-5 text-3xl font-black">Mis tickets</h1><p className="mt-2 text-sm text-slate-400">Consulta el estado de tus reservas y comprobantes.</p>
 {message&&<p className="mt-6 text-slate-300">{message}</p>}<div className="mt-6 space-y-4">{rows.map(o=><article key={o.id} className="rounded-xl border border-white/10 bg-white/5 p-5"><div className="flex flex-wrap justify-between gap-2"><b>{o.raffles?.title||"Rifa"}</b><span className="rounded-full bg-orange-400/15 px-3 py-1 text-xs text-orange-200">{o.status}</span></div><p className="mt-2 text-sm text-slate-400">Orden: {o.id}</p><p className="mt-1 text-sm">Total: {o.currency} {Number(o.subtotal).toFixed(2)}</p><div className="mt-3 flex flex-wrap gap-2">{(o.raffle_numbers||[]).map((n:any)=><span key={n.number_value} className="rounded-lg bg-black/30 px-3 py-2 text-sm">{n.number_value}</span>)}</div></article>)}</div></div></main>
}
