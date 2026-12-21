"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CreditCard, Music2, Pencil, Receipt, Ticket } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import ImagePicker, { type PickerItem } from "@/components/ImagePicker";
import { gallery, removeImages, uploadImages } from "@/lib/raffle";
import { Logo } from "@/components/SiteHeader";

type Tab = "rifas" | "pagos" | "metodos" | "musica";
const emptyMethod = { country_name: "", country_code: "", name: "", currency: "USD", account_holder: "", instructions: "", details: "", is_active: false };

function detailsToObject(text: string) {
  const out: Record<string, string> = {};
  text.split("\n").forEach((line) => {
    const i = line.indexOf(":");
    if (i > 0 && line.slice(i + 1).trim()) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  });
  return out;
}
const objectToDetails = (o: Record<string, string> | null) => Object.entries(o || {}).map(([k, v]) => `${k}: ${v}`).join("\n");
const statusBadge = (s: string) =>
  s === "active" || s === "approved" ? "badge b-ok" : s === "pending" || s === "paused" ? "badge b-wait" : s === "rejected" || s === "cancelled" ? "badge b-bad" : "badge b-off";
const statusText: Record<string, string> = { active: "Activa", paused: "Pausada", cancelled: "Archivada", finished: "Finalizada", draft: "Borrador", sold_out: "Agotada", pending: "Pendiente", approved: "Aprobada", rejected: "Rechazada", more_info: "Más info" };

export default function Admin() {
  const s = useMemo(() => createClient(), []);
  const [tab, setTab] = useState<Tab>("rifas");
  const [allowed, setAllowed] = useState(false);
  const [message, setMessage] = useState("Verificando acceso…");
  const [busy, setBusy] = useState(false);
  const [raffles, setRaffles] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [proofUrls, setProofUrls] = useState<Record<string, string>>({});
  const [methods, setMethods] = useState<any[]>([]);
  const [filter, setFilter] = useState<"pending" | "all">("pending");

  // formulario de rifa
  const [title, setTitle] = useState(""); const [prize, setPrize] = useState(""); const [description, setDescription] = useState("");
  const [price, setPrice] = useState("1"); const [currency, setCurrency] = useState("USD"); const [capacity, setCapacity] = useState("100");
  const [items, setItems] = useState<PickerItem[]>([]);
  const [editing, setEditing] = useState<any | null>(null);
  const [eForm, setEForm] = useState({ title: "", prize: "", description: "", price: "1", currency: "USD", capacity: "100", drawAt: "" });
  const [eItems, setEItems] = useState<PickerItem[]>([]);
  const [drawAt, setDrawAt] = useState("");
  const [music, setMusic] = useState<{ url: string; name: string; mode: string }>({ url: "", name: "", mode: "default" });

  // formulario de método de pago
  const [m, setM] = useState({ ...emptyMethod });
  const [editingId, setEditingId] = useState<string | null>(null);

  async function load() {
    if (!s) { setMessage("Faltan las variables de Supabase."); return; }
    const { data: { user } } = await s.auth.getUser();
    if (!user) { location.href = "/login"; return; }
    const { data: role } = await s.from("user_roles").select("role").eq("user_id", user.id).maybeSingle();
    if (role?.role !== "admin") { setMessage("Acceso restringido. Tu cuenta no tiene rol de administrador."); return; }
    setAllowed(true);
    const [r, o, pm] = await Promise.all([
      s.from("raffles").select("*").order("created_at", { ascending: false }),
      s.from("orders").select("*,raffles(title),raffle_numbers(number_value)").not("proof_path", "is", null).order("created_at", { ascending: false }).limit(100),
      s.from("payment_methods").select("*").order("created_at", { ascending: false }),
    ]);
    setRaffles(r.data || []); setOrders(o.data || []); setMethods(pm.data || []);
    const urls: Record<string, string> = {};
    await Promise.all((o.data || []).map(async (ord: any) => {
      const { data } = await s.storage.from("payment-proofs").createSignedUrl(ord.proof_path, 600);
      if (data?.signedUrl) urls[ord.id] = data.signedUrl;
    }));
    setProofUrls(urls);
    const { data: st } = await s.from("site_settings").select("key,value");
    const sv: Record<string, string> = {}; (st || []).forEach((x: any) => { sv[x.key] = x.value; });
    setMusic({ url: sv.music_url || "", name: sv.music_name || "", mode: sv.music_mode || "default" });
    setMessage("");
  }
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Guarda cambios en la rifa; si aún no ejecutaste la migración v7 (columna image_urls), guarda solo la foto de portada.
  async function updateRaffleRow(id: string, patch: Record<string, any>) {
    if (!s) return { error: { message: "Sin conexión" } as any, legacy: false };
    let { error } = await s.from("raffles").update(patch).eq("id", id);
    if (error && /image_urls/.test(error.message)) {
      const { image_urls, ...rest } = patch;
      ({ error } = await s.from("raffles").update(rest).eq("id", id));
      return { error, legacy: !error };
    }
    return { error, legacy: false };
  }

  async function createRaffle(e: React.FormEvent) {
    e.preventDefault(); if (!s) return; setBusy(true); setMessage("");
    let urls: string[] = [];
    if (items.length) {
      const up = await uploadImages(s, items.map((i) => i.file!).filter(Boolean));
      if (up.error) { setBusy(false); setMessage(up.error); return; }
      urls = up.urls;
    }
    const n = Number(capacity);
    const row: Record<string, any> = { image_url: urls[0] || null, image_urls: urls, draw_at: drawAt ? new Date(drawAt).toISOString() : null, title, prize, description, price: Number(price), currency, capacity: n, target: n, number_start: 1, number_end: n, number_digits: Math.max(1, String(n).length), status: "active" };
    let { error } = await s.from("raffles").insert(row);
    let legacy = false;
    if (error && /image_urls/.test(error.message)) { delete row.image_urls; ({ error } = await s.from("raffles").insert(row)); legacy = !error; }
    setBusy(false);
    if (error) { if (urls.length) await removeImages(s, urls); setMessage(error.message); return; }
    setMessage(legacy && urls.length > 1 ? "Rifa publicada con la foto de portada. Para guardar varias fotos ejecuta la migración v7 en Supabase." : "Rifa creada y publicada.");
    setTitle(""); setPrize(""); setDescription(""); setItems([]); setDrawAt(""); void load();
  }

  function startEdit(r: any) {
    const d = r.draw_at ? new Date(r.draw_at) : null;
    setEditing(r);
    setEForm({ title: r.title, prize: r.prize || "", description: r.description || "", price: String(r.price), currency: (r.currency || "USD").trim(), capacity: String(r.capacity ?? r.target ?? ""), drawAt: d ? new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "" });
    setEItems(gallery(r).map((url) => ({ key: url, url })));
    setTimeout(() => document.getElementById("editar-rifa")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }
  async function saveEdit(e: React.FormEvent) {
    e.preventDefault(); if (!s || !editing) return;
    const r = editing; const cap = Number(eForm.capacity);
    if (r.capacity && cap < Number(r.capacity) && Number(r.sold) > 0) { setMessage("Esta rifa ya tiene ventas: la cantidad de números solo se puede aumentar."); return; }
    if (cap < Number(r.sold || 0)) { setMessage("La cantidad no puede ser menor que los números ya vendidos."); return; }
    setBusy(true); setMessage("");
    const fresh = eItems.filter((i) => i.file);
    const up = fresh.length ? await uploadImages(s, fresh.map((i) => i.file!)) : { urls: [] as string[] };
    if (up.error) { setBusy(false); setMessage(up.error); return; }
    let k = 0; const finalUrls = eItems.map((i) => (i.file ? up.urls[k++] : i.url));
    const removed = gallery(r).filter((u) => !finalUrls.includes(u));
    const patch: Record<string, any> = { title: eForm.title, prize: eForm.prize, description: eForm.description, price: Number(eForm.price), draw_at: eForm.drawAt ? new Date(eForm.drawAt).toISOString() : null, image_url: finalUrls[0] || null, image_urls: finalUrls };
    if (Number(r.sold || 0) === 0) patch.currency = eForm.currency;
    if (cap && cap !== Number(r.capacity)) Object.assign(patch, { capacity: cap, target: cap, number_end: Number(r.number_start ?? 1) + cap - 1, number_digits: Math.max(Number(r.number_digits || 1), String(cap).length) });
    const res = await updateRaffleRow(r.id, patch);
    setBusy(false);
    if (res.error) { if (up.urls.length) await removeImages(s, up.urls); setMessage(res.error.message); return; }
    if (removed.length) await removeImages(s, removed);
    setMessage(res.legacy && finalUrls.length > 1 ? "Cambios guardados con la foto de portada. Para varias fotos ejecuta la migración v7 en Supabase." : "Rifa actualizada.");
    setEditing(null); setEItems([]); void load();
  }
  async function setRaffleStatus(id: string, status: string) {
    if (!s) return; setBusy(true);
    const { error } = await s.from("raffles").update({ status }).eq("id", id);
    setBusy(false); setMessage(error ? error.message : "Estado actualizado."); if (!error) void load();
  }
  async function deleteRaffle(r: any) {
    if (!s) return;
    const sold = Number(r.sold || 0);
    const warn = sold > 0 ? `\n\n⚠️ Esta rifa tiene ${sold} número(s) vendido(s). Se borrarán también sus compras y comprobantes de la base de datos.` : "";
    if (!confirm(`¿Eliminar por completo la rifa "${r.title}"?${warn}\n\nEsta acción no se puede deshacer.`)) return;
    setBusy(true);
    const { error } = await s.rpc("admin_delete_raffle", { p_raffle_id: r.id });
    setBusy(false);
    setMessage(error ? error.message : "Rifa eliminada por completo.");
    if (!error) void load();
  }
  async function review(id: string, decision: "approved" | "rejected") {
    if (!s) return;
    if (!confirm(decision === "approved" ? "¿Aprobar este pago? Los números quedarán vendidos." : "¿Rechazar este pago? Los números se liberarán.")) return;
    setBusy(true);
    const { error } = await s.rpc("admin_review_order", { p_order_id: id, p_decision: decision, p_note: "Revisión desde panel" });
    setBusy(false); setMessage(error ? error.message : "Orden revisada."); if (!error) void load();
  }
  async function saveMethod(e: React.FormEvent) {
    e.preventDefault(); if (!s) return; setBusy(true);
    const row = { country_name: m.country_name, country_code: m.country_code.toUpperCase().slice(0, 2), name: m.name, currency: m.currency.toUpperCase().slice(0, 3), account_holder: m.account_holder || null, instructions: m.instructions, account_details: detailsToObject(m.details), is_active: m.is_active };
    const { error } = editingId ? await s.from("payment_methods").update(row).eq("id", editingId) : await s.from("payment_methods").insert(row);
    setBusy(false); setMessage(error ? error.message : editingId ? "Método actualizado." : "Método agregado.");
    if (!error) { setM({ ...emptyMethod }); setEditingId(null); void load(); }
  }
  async function toggleMethod(x: any) {
    if (!s) return; const { error } = await s.from("payment_methods").update({ is_active: !x.is_active }).eq("id", x.id);
    setMessage(error ? error.message : x.is_active ? "Método desactivado." : "Método activado."); if (!error) void load();
  }
  async function deleteMethod(x: any) {
    if (!s || !confirm(`¿Eliminar el método "${x.name}"?`)) return;
    const { error } = await s.from("payment_methods").delete().eq("id", x.id);
    setMessage(error ? error.message : "Método eliminado."); if (!error) void load();
  }
  function editMethod(x: any) {
    setEditingId(x.id);
    setM({ country_name: x.country_name, country_code: x.country_code, name: x.name, currency: x.currency, account_holder: x.account_holder || "", instructions: x.instructions || "", details: objectToDetails(x.account_details), is_active: x.is_active });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveSettings(rows: { key: string; value: string }[]) {
    if (!s) return false;
    const { error } = await s.from("site_settings").upsert(rows.map((r) => ({ ...r, updated_at: new Date().toISOString() })));
    if (error) { setMessage(error.message); return false; }
    return true;
  }
  async function uploadMusic(file?: File) {
    if (!s || !file) return;
    if (!file.type.startsWith("audio/") || file.size > 15 * 1024 * 1024) { setMessage("Usa un archivo de audio (MP3, OGG, WAV o M4A) de máximo 15 MB."); return; }
    setBusy(true); setMessage("Subiendo música…");
    const path = `music-${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const { error } = await s.storage.from("site-audio").upload(path, file, { contentType: file.type, upsert: false });
    if (error) { setBusy(false); setMessage(error.message); return; }
    const url = s.storage.from("site-audio").getPublicUrl(path).data.publicUrl;
    const ok = await saveSettings([{ key: "music_url", value: url }, { key: "music_name", value: file.name }, { key: "music_mode", value: "custom" }]);
    setBusy(false);
    if (ok) { setMessage("Música actualizada. Los visitantes la oirán al recargar la página."); void load(); }
  }
  async function setMusicMode(mode: "default" | "off") {
    setBusy(true);
    const ok = await saveSettings([{ key: "music_mode", value: mode }]);
    setBusy(false);
    if (ok) { setMessage(mode === "off" ? "Música desactivada para todos." : "Se usará la melodía por defecto."); void load(); }
  }
  const shownOrders = orders.filter((o) => filter === "all" || o.status === "pending");
  const pendingCount = orders.filter((o) => o.status === "pending").length;

  return (
    <main className="app-bg min-h-screen px-4 py-8 text-white">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-1 text-sm font-bold text-[#f6b93b]"><ArrowLeft size={16} aria-hidden /> Ver sitio</Link>
          <Logo className="!text-2xl" />
        </div>
        <h1 className="font-display mt-5 text-5xl">Administración</h1>
        {message && <p className="glass mt-4 rounded-2xl p-3 text-sm">{message}</p>}

        {allowed && <>
          <div className="mt-6 flex flex-wrap gap-2">
            <button onClick={() => setTab("rifas")} className={`tab ${tab === "rifas" ? "tab-on" : ""}`}><Ticket size={16} aria-hidden /> Rifas ({raffles.length})</button>
            <button onClick={() => setTab("pagos")} className={`tab ${tab === "pagos" ? "tab-on" : ""}`}><Receipt size={16} aria-hidden /> Comprobantes{pendingCount ? ` (${pendingCount})` : ""}</button>
            <button onClick={() => setTab("metodos")} className={`tab ${tab === "metodos" ? "tab-on" : ""}`}><CreditCard size={16} aria-hidden /> Métodos de pago ({methods.length})</button>
            <button onClick={() => setTab("musica")} className={`tab ${tab === "musica" ? "tab-on" : ""}`}><Music2 size={16} aria-hidden /> Música</button>
          </div>

          {tab === "rifas" && <>
            <form onSubmit={createRaffle} className="panel-gold mt-6 grid gap-3 rounded-3xl p-5 sm:grid-cols-2">
              <h2 className="font-display text-3xl sm:col-span-2">Nueva rifa</h2>
              <input required placeholder="Nombre de la rifa" value={title} onChange={(e) => setTitle(e.target.value)} className="field" />
              <input required placeholder="Premio" value={prize} onChange={(e) => setPrize(e.target.value)} className="field" />
              <textarea rows={2} placeholder="Descripción" value={description} onChange={(e) => setDescription(e.target.value)} className="field sm:col-span-2" />
              <input required type="number" min="0.01" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Precio por número" className="field" />
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="field"><option>USD</option><option>VES</option><option>EUR</option><option>COP</option><option>MXN</option></select>
              <input required type="number" min="1" value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="Cantidad de números" className="field sm:col-span-2" />
              <label className="text-sm text-[#d9c9b6] sm:col-span-2">Fecha y hora del sorteo<input type="datetime-local" value={drawAt} onChange={(e) => setDrawAt(e.target.value)} className="field mt-2" /></label>
              <div className="sm:col-span-2"><p className="mb-2 text-sm font-bold">Imagen de la rifa</p><ImagePicker items={items} onChange={setItems} onError={(m) => setMessage(m)} /></div>
              <button disabled={busy} className="btn btn-primary sm:col-span-2">{busy ? "Procesando…" : "Publicar rifa"}</button>
            </form>

            {editing && <form id="editar-rifa" onSubmit={saveEdit} className="panel-gold mt-6 grid scroll-mt-4 gap-3 rounded-3xl p-5 sm:grid-cols-2">
              <h2 className="font-display text-3xl sm:col-span-2">Editar rifa</h2>
              <input required placeholder="Nombre de la rifa" value={eForm.title} onChange={(e) => setEForm({ ...eForm, title: e.target.value })} className="field" />
              <input required placeholder="Premio" value={eForm.prize} onChange={(e) => setEForm({ ...eForm, prize: e.target.value })} className="field" />
              <textarea rows={2} placeholder="Descripción" value={eForm.description} onChange={(e) => setEForm({ ...eForm, description: e.target.value })} className="field sm:col-span-2" />
              <input required type="number" min="0.01" step="0.01" value={eForm.price} onChange={(e) => setEForm({ ...eForm, price: e.target.value })} placeholder="Precio por número" className="field" />
              <select value={eForm.currency} disabled={Number(editing.sold || 0) > 0} onChange={(e) => setEForm({ ...eForm, currency: e.target.value })} className="field"><option>USD</option><option>VES</option><option>EUR</option><option>COP</option><option>MXN</option></select>
              <label className="text-sm text-[#d9c9b6] sm:col-span-2">Cantidad de números{Number(editing.sold || 0) > 0 ? ` (ya hay ${editing.sold} vendidos: solo se puede aumentar)` : ""}<input required type="number" min={Math.max(1, Number(editing.sold || 0))} value={eForm.capacity} onChange={(e) => setEForm({ ...eForm, capacity: e.target.value })} className="field mt-2" /></label>
              <label className="text-sm text-[#d9c9b6] sm:col-span-2">Fecha y hora del sorteo<input type="datetime-local" value={eForm.drawAt} onChange={(e) => setEForm({ ...eForm, drawAt: e.target.value })} className="field mt-2" /></label>
              <div className="sm:col-span-2"><p className="mb-2 text-sm font-bold">Fotos (la primera es la portada)</p><ImagePicker items={eItems} onChange={setEItems} onError={(m) => setMessage(m)} /></div>
              <div className="flex gap-2 sm:col-span-2"><button disabled={busy} className="btn btn-primary flex-1">{busy ? "Guardando…" : "Guardar cambios"}</button><button type="button" onClick={() => { eItems.forEach((i) => i.file && URL.revokeObjectURL(i.url)); setEditing(null); setEItems([]); }} className="btn btn-ghost">Cancelar</button></div>
            </form>}

            <div className="mt-6 grid gap-3">
              {raffles.map((r) => (
                <div key={r.id} className="glass flex flex-wrap items-center gap-4 rounded-2xl p-4">
                  <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#f6b93b]/10 text-2xl">
                    {gallery(r)[0] ? <img src={gallery(r)[0]} alt={r.title} className="h-full w-full object-cover" /> : "🎁"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-black">{r.title}</p>
                    <p className="text-xs text-[#b9a998]">{r.currency} {Number(r.price).toFixed(2)} · {r.sold} vendidos de {r.capacity ?? "∞"}{gallery(r).length > 1 ? ` · ${gallery(r).length} fotos` : ""}</p>
                    <span className={statusBadge(r.status)}>{statusText[r.status] || r.status}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button disabled={busy} onClick={() => startEdit(r)} className="btn btn-ghost px-3 py-2 text-xs"><Pencil size={14} aria-hidden /> Editar</button>
                    {r.status === "active"
                      ? <button disabled={busy} onClick={() => void setRaffleStatus(r.id, "paused")} className="btn btn-ghost px-3 py-2 text-xs">Pausar</button>
                      : <button disabled={busy} onClick={() => void setRaffleStatus(r.id, "active")} className="btn btn-ok px-3 py-2 text-xs">Activar</button>}
                    <button disabled={busy} onClick={() => void deleteRaffle(r)} className="btn btn-bad px-3 py-2 text-xs">Quitar</button>
                  </div>
                </div>
              ))}
              {!raffles.length && <p className="text-sm text-[#b9a998]">Aún no hay rifas. Crea la primera arriba.</p>}
            </div>
          </>}

          {tab === "pagos" && <>
            <div className="mt-6 flex gap-2">
              <button onClick={() => setFilter("pending")} className={`tab ${filter === "pending" ? "tab-on" : ""}`}>Pendientes</button>
              <button onClick={() => setFilter("all")} className={`tab ${filter === "all" ? "tab-on" : ""}`}>Historial</button>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {shownOrders.map((o) => (
                <article key={o.id} className="glass overflow-hidden rounded-2xl">
                  {proofUrls[o.id] && <a href={proofUrls[o.id]} target="_blank" rel="noopener noreferrer"><img src={proofUrls[o.id]} alt="Comprobante" className="h-52 w-full bg-black/30 object-contain" /></a>}
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2"><b className="truncate">{o.raffles?.title || "Rifa"}</b><span className={statusBadge(o.status)}>{statusText[o.status] || o.status}</span></div>
                    <p className="mt-1 text-sm text-[#d9c9b6]">{o.currency} {Number(o.subtotal).toFixed(2)}{o.payment_reference ? ` · Ref: ${o.payment_reference}` : ""}</p>
                    <p className="mt-1 break-all text-xs text-[#8d7f72]">Orden {o.id}</p>
                    {!!o.raffle_numbers?.length && <div className="mt-2 flex flex-wrap gap-1">{o.raffle_numbers.map((n: any) => <span key={n.number_value} className="rounded-lg bg-[#f6b93b]/20 px-2 py-1 text-xs">{n.number_value}</span>)}</div>}
                    {o.status === "pending" && <div className="mt-4 flex gap-2">
                      <button disabled={busy} onClick={() => void review(o.id, "approved")} className="btn btn-ok flex-1">Aprobar</button>
                      <button disabled={busy} onClick={() => void review(o.id, "rejected")} className="btn btn-bad flex-1">Rechazar</button>
                    </div>}
                  </div>
                </article>
              ))}
              {!shownOrders.length && <p className="text-sm text-[#b9a998]">No hay comprobantes {filter === "pending" ? "pendientes" : "todavía"}.</p>}
            </div>
          </>}

          {tab === "musica" && <section className="glass mt-6 rounded-3xl p-5">
            <h2 className="text-lg font-black">Música de fondo</h2>
            <p className="mt-1 text-sm text-[#b9a998]">Estado actual: <b className="text-white">{music.mode === "custom" ? `Tu archivo (${music.name || "audio"})` : music.mode === "off" ? "Desactivada para todos" : "Melodía por defecto"}</b></p>
            {music.mode === "custom" && music.url && <audio controls loop src={music.url} className="mt-4 w-full" />}
            <label className="mt-5 block text-sm font-bold text-slate-200">Subir una canción nueva (MP3, OGG, WAV o M4A, máx. 15 MB)
              <input type="file" accept="audio/*" disabled={busy} onChange={(e) => void uploadMusic(e.target.files?.[0])} className="mt-2 block w-full text-sm text-[#d9c9b6] " />
            </label>
            <div className="mt-5 flex flex-wrap gap-2">
              <button disabled={busy} onClick={() => void setMusicMode("default")} className="btn btn-ghost">Usar melodía por defecto</button>
              <button disabled={busy} onClick={() => void setMusicMode("off")} className="btn btn-bad">Quitar música para todos</button>
            </div>
            <p className="mt-4 text-xs text-[#8d7f72]">Sube solo música que tengas derecho a usar (propia, con licencia o libre de derechos). Los visitantes siempre tienen el botón de silenciar.</p>
          </section>}

          {tab === "metodos" && <>
            <form onSubmit={saveMethod} className="glass mt-6 grid gap-3 rounded-3xl p-5 sm:grid-cols-2">
              <h2 className="text-lg font-black sm:col-span-2">{editingId ? "Editar método de pago" : "Nuevo método de pago"}</h2>
              <input required placeholder="País (ej. Venezuela)" value={m.country_name} onChange={(e) => setM({ ...m, country_name: e.target.value })} className="field" />
              <input required maxLength={2} placeholder="Código país (VE)" value={m.country_code} onChange={(e) => setM({ ...m, country_code: e.target.value })} className="field" />
              <input required placeholder="Nombre (Pago móvil, Zelle, Banco…)" value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} className="field" />
              <select value={m.currency} onChange={(e) => setM({ ...m, currency: e.target.value })} className="field"><option>USD</option><option>VES</option><option>EUR</option><option>COP</option><option>MXN</option></select>
              <input placeholder="Titular de la cuenta" value={m.account_holder} onChange={(e) => setM({ ...m, account_holder: e.target.value })} className="field sm:col-span-2" />
              <textarea rows={2} placeholder="Instrucciones para el cliente" value={m.instructions} onChange={(e) => setM({ ...m, instructions: e.target.value })} className="field sm:col-span-2" />
              <textarea rows={4} placeholder={"Datos de pago, una línea por dato:\nBanco: Banesco\nTeléfono: 0414-0000000\nCédula: V-12345678"} value={m.details} onChange={(e) => setM({ ...m, details: e.target.value })} className="field sm:col-span-2" />
              <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={m.is_active} onChange={(e) => setM({ ...m, is_active: e.target.checked })} /> Activo (visible para los clientes)</label>
              <div className="flex gap-2 sm:col-span-2">
                <button disabled={busy} className="btn btn-gold flex-1">{editingId ? "Guardar cambios" : "Agregar método"}</button>
                {editingId && <button type="button" onClick={() => { setEditingId(null); setM({ ...emptyMethod }); }} className="btn btn-ghost">Cancelar</button>}
              </div>
            </form>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {methods.map((x) => (
                <div key={x.id} className="glass rounded-2xl p-4">
                  <div className="flex items-center justify-between gap-2"><b>{x.name}</b><span className={x.is_active ? "badge b-ok" : "badge b-off"}>{x.is_active ? "Activo" : "Inactivo"}</span></div>
                  <p className="text-xs text-[#b9a998]">{x.country_name} · {x.currency}{x.account_holder ? ` · ${x.account_holder}` : ""}</p>
                  {x.account_details && <pre className="mt-2 whitespace-pre-wrap text-xs text-[#d9c9b6]">{objectToDetails(x.account_details)}</pre>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button onClick={() => void toggleMethod(x)} className="btn btn-ghost px-3 py-2 text-xs">{x.is_active ? "Desactivar" : "Activar"}</button>
                    <button onClick={() => editMethod(x)} className="btn btn-ghost px-3 py-2 text-xs">Editar</button>
                    <button onClick={() => void deleteMethod(x)} className="btn btn-bad px-3 py-2 text-xs">Eliminar</button>
                  </div>
                </div>
              ))}
              {!methods.length && <p className="text-sm text-[#b9a998]">Aún no hay métodos de pago.</p>}
            </div>
          </>}
        </>}
      </div>
    </main>
  );
}
