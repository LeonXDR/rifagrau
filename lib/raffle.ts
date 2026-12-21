import type { SupabaseClient } from "@supabase/supabase-js";

export type Raffle = {
  id: string; title: string; description: string; prize: string; price: number; currency: string;
  sold: number; capacity: number | null; target: number | null; status: string; draw_at: string | null;
  image_url: string | null; image_urls?: string[] | null; number_start?: number; number_digits?: number; number_prefix?: string;
  winner_name?: string | null; winner_number?: number | null; created_at?: string;
};

export const BUCKET = "raffle-images";
export const MAX_IMAGE_MB = 5;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Todas las fotos de una rifa (la primera es la portada). Compatible con rifas antiguas de una sola foto. */
export function gallery(r: Pick<Raffle, "image_url" | "image_urls">): string[] {
  const list = r.image_urls && r.image_urls.length ? r.image_urls : r.image_url ? [r.image_url] : [];
  return list.filter(Boolean);
}
export function percentOf(r: Raffle) {
  const cap = r.capacity ?? r.target;
  return cap ? Math.min(100, Math.round((Number(r.sold || 0) / cap) * 1000) / 10) : 0;
}
export const money = (currency: string, n: number) =>
  `${currency} ${Number(n).toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function timeLeft(iso: string | null) {
  if (!iso) return "Fecha por anunciar";
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "Sorteo en curso";
  const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000), m = Math.floor((ms % 3600000) / 60000);
  if (d > 0) return `Faltan ${d} d ${h} h`;
  if (h > 0) return `Faltan ${h} h ${m} min`;
  return `Faltan ${m} min`;
}
export const dateText = (iso: string | null, withTime = false) => iso
  ? new Date(iso).toLocaleString("es-VE", withTime ? { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "short", year: "numeric" })
  : "Por anunciar";

export function validateImage(file: File): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return `"${file.name}": usa JPG, JPEG, PNG o WEBP.`;
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) return `"${file.name}": pesa más de ${MAX_IMAGE_MB} MB.`;
  return null;
}

/** Sube las fotos al bucket público "raffle-images" y devuelve sus URLs públicas (nunca Base64 en la base de datos). */
export async function uploadImages(s: SupabaseClient, files: File[]): Promise<{ urls: string[]; error?: string }> {
  const urls: string[] = []; const paths: string[] = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const path = `${Date.now()}-${i}-${f.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const { error } = await s.storage.from(BUCKET).upload(path, f, { contentType: f.type, upsert: false });
    if (error) { if (paths.length) await s.storage.from(BUCKET).remove(paths); return { urls: [], error: error.message }; }
    paths.push(path);
    urls.push(s.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
  }
  return { urls };
}

export function pathFromUrl(url: string) {
  const marker = `/${BUCKET}/`;
  const i = url.indexOf(marker);
  return i < 0 ? null : decodeURIComponent(url.slice(i + marker.length).split("?")[0]);
}
export async function removeImages(s: SupabaseClient, urls: string[]) {
  const paths = urls.map(pathFromUrl).filter(Boolean) as string[];
  if (paths.length) await s.storage.from(BUCKET).remove(paths);
}
