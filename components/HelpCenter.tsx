"use client";
import { useState } from "react";
import { MessageCircle } from "lucide-react";

const clean = (v?: string) => (v || "").replace(/\D/g, "");
// Next.js solo expone las NEXT_PUBLIC_* si se leen con el nombre literal
const supports = [
  { n: clean(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER), title: process.env.NEXT_PUBLIC_WHATSAPP_LABEL || "WhatsApp Soporte", sub: "Hablar con un operador humano" },
  { n: clean(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER_2), title: process.env.NEXT_PUBLIC_WHATSAPP_LABEL_2 || "WhatsApp Soporte 2", sub: "Otra línea de atención" },
].filter((x) => x.n);
const rules = [
  { t: "Registro obligatorio", d: "Para participar debes crear una cuenta con datos reales: nombre, correo y teléfono de contacto. Es tu responsabilidad mantenerlos actualizados." },
  { t: "Reserva de números", d: "Al elegir tus números quedan reservados por un tiempo limitado. Si no envías tu comprobante antes de que termine, se liberan para otras personas." },
  { t: "Comprobante y verificación", d: "Realiza el pago con alguno de los métodos disponibles y sube la foto del comprobante. Un administrador lo revisa manualmente; tu participación queda confirmada solo cuando se aprueba." },
  { t: "Edad y legalidad", d: "La participación está reservada a personas mayores de edad y sujeta a las leyes de tu país." },
];

export default function HelpCenter() {
  const [open, setOpen] = useState(false);
  const [item, setItem] = useState<number | null>(0);
  return (<>
    <button onClick={() => setOpen(true)} aria-label="Centro de atención" className="btn btn-violet fixed bottom-24 right-4 z-50"><MessageCircle size={18} aria-hidden /> Ayuda</button>
    {open && <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-3 sm:items-center" onClick={() => setOpen(false)}>
      <div onClick={(e) => e.stopPropagation()} className="panel-gold max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl p-5">
        <div className="flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-widest text-[#f6b93b]">Centro de atención</p><button onClick={() => setOpen(false)} className="btn btn-ghost px-3 py-1 text-xs">Cerrar</button></div>
        {supports.length ? <div className="mt-4 space-y-3">{supports.map((w) => <a key={w.n} href={`https://wa.me/${w.n}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-4">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-400 text-xl">💬</span>
          <span><b className="block">{w.title}</b><span className="text-xs text-slate-300">{w.sub}</span></span>
        </a>)}</div> : <p className="mt-4 rounded-2xl bg-white/5 p-4 text-sm text-slate-300">El contacto de soporte aún no está configurado.</p>}
        <div className="mt-4 space-y-2">
          {rules.map((r, i) => <div key={r.t} className="rounded-2xl border border-white/10 bg-white/5">
            <button onClick={() => setItem(item === i ? null : i)} className="flex w-full items-center justify-between p-4 text-left text-sm font-bold"><span><span className="mr-2 text-[#f6b93b]">●</span>{r.t}</span><span>{item === i ? "−" : "+"}</span></button>
            {item === i && <p className="px-4 pb-4 text-sm text-slate-300">{r.d}</p>}
          </div>)}
        </div>
      </div>
    </div>}
  </>);
}
