"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LogIn, LogOut, ShieldCheck, Ticket } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function Logo({ className = "" }: { className?: string }) {
  return <Link href="/" className={`font-display text-3xl leading-none text-white ${className}`} aria-label="RifasGrau, inicio">
    RIFAS<span className="text-[#f6b93b]">GRAU</span>
  </Link>;
}

export default function SiteHeader() {
  const supabase = useMemo(() => createClient(), []);
  const [user, setUser] = useState<any>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    (async () => {
      const { data } = await supabase.auth.getUser();
      setUser(data.user);
      if (data.user) {
        const { data: role } = await supabase.from("user_roles").select("role").eq("user_id", data.user.id).maybeSingle();
        setIsAdmin(role?.role === "admin");
      }
    })();
  }, [supabase]);

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#090504]/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Logo />
        <nav className="flex items-center gap-2 text-sm font-bold">
          <Link href="/account" className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 hover:border-[#f6b93b]">
            <Ticket size={18} aria-hidden /> <span className="hidden sm:inline">Mis tickets</span><span className="sm:hidden">Tickets</span>
          </Link>
          {isAdmin && <Link href="/admin" aria-label="Administración" className="grid h-10 w-10 place-items-center rounded-full border border-[#f6b93b]/60 text-[#f6b93b]"><ShieldCheck size={20} aria-hidden /></Link>}
          {user
            ? <button onClick={async () => { await supabase?.auth.signOut(); setUser(null); setIsAdmin(false); }} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2"><LogOut size={18} aria-hidden /> Salir</button>
            : <Link href="/login" className="btn btn-primary px-4 py-2"><LogIn size={18} aria-hidden /> Entrar</Link>}
        </nav>
      </div>
    </header>
  );
}
