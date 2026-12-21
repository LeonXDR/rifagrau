"use client";
import {useState} from "react";
import Link from "next/link";
import {createClient} from "@/lib/supabase/client";

export default function LoginPage(){
 const supabase=createClient();
 const [email,setEmail]=useState(""); const [password,setPassword]=useState("");
 const [name,setName]=useState(""); const [mode,setMode]=useState<"in"|"up">("in");
 const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");
 async function submit(e:React.FormEvent){
  e.preventDefault(); if(!supabase){setMessage("Faltan las variables públicas de Supabase.");return;}
  setBusy(true);setMessage("");
  if(mode==="in"){
   const {error}=await supabase.auth.signInWithPassword({email,password});
   if(error)setMessage(error.message);else location.href="/account";
  }else{
   const {data,error}=await supabase.auth.signUp({email,password,options:{data:{full_name:name}}});
   if(error)setMessage(error.message);else setMessage(data.session?"Cuenta creada. Ya puedes entrar.":"Cuenta creada. Revisa tu correo para confirmar el registro.");
  }
  setBusy(false);
 }
 return <main className="grid min-h-screen place-items-center bg-[#080D18] px-4 text-white"><form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#101b30] p-7">
 <Link href="/" className="text-sm text-orange-300">← Volver a RifasGrau</Link><h1 className="mt-5 text-3xl font-black">{mode==="in"?"Iniciar sesión":"Crear cuenta"}</h1><p className="mt-2 text-sm text-slate-400">Accede para reservar números y consultar tus comprobantes.</p>
 <div className="mt-6 flex rounded-xl bg-black/20 p-1"><button type="button" onClick={()=>setMode("in")} className={`flex-1 rounded-lg py-2 text-sm ${mode==="in"?"bg-orange-400 font-bold text-slate-950":""}`}>Entrar</button><button type="button" onClick={()=>setMode("up")} className={`flex-1 rounded-lg py-2 text-sm ${mode==="up"?"bg-orange-400 font-bold text-slate-950":""}`}>Registrarme</button></div>
 {mode==="up"&&<label className="mt-4 block text-sm">Nombre<input required value={name} onChange={e=>setName(e.target.value)} className="mt-2 w-full rounded-lg border border-white/15 bg-black/20 p-3"/></label>}
 <label className="mt-4 block text-sm">Correo<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 w-full rounded-lg border border-white/15 bg-black/20 p-3"/></label>
 <label className="mt-4 block text-sm">Contraseña<input required minLength={8} type="password" value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 w-full rounded-lg border border-white/15 bg-black/20 p-3"/></label>
 <button disabled={busy} className="mt-6 w-full rounded-xl bg-orange-400 py-3 font-black text-slate-950">{busy?"Un momento…":mode==="in"?"Entrar":"Crear cuenta"}</button>
 {message&&<p className="mt-4 rounded-lg bg-white/5 p-3 text-sm text-slate-200">{message}</p>}
 </form></main>
}
