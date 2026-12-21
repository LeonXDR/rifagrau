"use client";
import { useEffect, useRef } from "react";
import { ImagePlus, Star, X } from "lucide-react";
import { validateImage, MAX_IMAGE_MB } from "@/lib/raffle";

export type PickerItem = { key: string; url: string; file?: File };

/** Selector de fotos: galería/archivos del dispositivo, vista previa, portada, quitar. Varias imágenes. */
export default function ImagePicker({ items, onChange, onError, max = 8 }: {
  items: PickerItem[]; onChange: (items: PickerItem[]) => void; onError: (msg: string) => void; max?: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => () => { itemsRef.current.forEach((i) => i.file && URL.revokeObjectURL(i.url)); }, []);

  function add(list: FileList | null) {
    if (!list) return;
    const next = [...items]; let err = "";
    for (const f of Array.from(list)) {
      if (next.length >= max) { err = `Máximo ${max} fotos por rifa.`; break; }
      const bad = validateImage(f); if (bad) { err = bad; continue; }
      next.push({ key: `${Date.now()}-${Math.random().toString(36).slice(2)}`, url: URL.createObjectURL(f), file: f });
    }
    onError(err); onChange(next);
    if (input.current) input.current.value = "";
  }
  function remove(key: string) {
    const it = items.find((i) => i.key === key); if (it?.file) URL.revokeObjectURL(it.url);
    onChange(items.filter((i) => i.key !== key));
  }
  function cover(key: string) {
    const it = items.find((i) => i.key === key); if (!it) return;
    onChange([it, ...items.filter((i) => i.key !== key)]);
  }

  return (
    <div>
      {!!items.length && <div className="grid grid-cols-3 gap-2">
        {items.map((it, idx) => (
          <div key={it.key} className={`relative overflow-hidden rounded-2xl border border-white/10 bg-black/40 ${idx === 0 ? "col-span-2 row-span-2" : ""}`}>
            <img src={it.url} alt={`Foto ${idx + 1}`} className={`w-full object-cover ${idx === 0 ? "h-full min-h-[10rem]" : "aspect-square"}`} />
            {idx === 0 && <span className="badge b-gold absolute left-2 top-2">Portada</span>}
            <div className="absolute right-2 top-2 flex gap-1.5">
              {idx !== 0 && <button type="button" onClick={() => cover(it.key)} aria-label="Usar como portada" title="Usar como portada" className="grid h-8 w-8 place-items-center rounded-full bg-black/70 text-[#f6b93b]"><Star size={16} /></button>}
              <button type="button" onClick={() => remove(it.key)} aria-label="Quitar foto" title="Quitar foto" className="grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white"><X size={16} /></button>
            </div>
          </div>
        ))}
      </div>}
      <button type="button" onClick={() => input.current?.click()} className="mt-3 flex w-full flex-col items-center gap-1 rounded-2xl border border-dashed border-[#f6b93b]/50 bg-[#f6b93b]/5 px-4 py-5 text-sm text-[#ffd98a]">
        <ImagePlus size={26} aria-hidden />
        <b>{items.length ? "Agregar más fotos" : "Subir fotos del premio"}</b>
        <span className="text-xs text-[#b9a998]">Galería o archivos · JPG, JPEG, PNG o WEBP · máx. {MAX_IMAGE_MB} MB c/u</span>
      </button>
      <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => add(e.target.files)} />
    </div>
  );
}
