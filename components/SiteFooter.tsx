import Link from "next/link";
import { Logo } from "./SiteHeader";

export default function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-black/40 px-4 pb-28 pt-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-3 text-sm text-[#b9a998]">Elige tus números, paga con tu método favorito y sigue tu participación desde tu cuenta.</p>
        </div>
        <div className="flex gap-8 text-sm">
          <div className="flex flex-col gap-2"><b>Cuenta</b><Link href="/login" className="text-[#b9a998]">Entrar o registrarme</Link><Link href="/account" className="text-[#b9a998]">Mis tickets</Link></div>
          <div className="flex flex-col gap-2"><b>Ayuda</b><span className="text-[#b9a998]">Botón «Ayuda» y WhatsApp de soporte</span></div>
        </div>
      </div>
      <p className="mx-auto mt-8 max-w-6xl text-xs text-[#8d7f72]">© {new Date().getFullYear()} RifasGrau. Participación solo para mayores de edad y sujeta a términos y leyes aplicables.</p>
    </footer>
  );
}
