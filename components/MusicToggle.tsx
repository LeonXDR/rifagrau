"use client";
import { useEffect, useRef, useState } from "react";

// Melodía original generada con Web Audio (sin archivos, sin derechos de autor).
const BPM = 104;
const EIGHTH = 60 / BPM / 2;
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
// 4 compases (32 corcheas): Do - La menor - Fa - Sol
const MELODY = [76,0,79,76,72,76,79,0, 76,0,81,79,76,72,69,0, 77,0,81,77,72,77,81,0, 79,0,83,79,74,79,83,0];
const BASS = [48, 45, 41, 43];

type Engine = { ctx: AudioContext; timer: ReturnType<typeof setInterval> };

function createEngine(): Engine | null {
  const AC = window.AudioContext || (window as any).webkitAudioContext;
  if (!AC) return null;
  const ctx: AudioContext = new AC();
  const master = ctx.createGain();
  master.gain.value = 0.2;
  master.connect(ctx.destination);
  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.05), ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  const tone = (t: number, freq: number, dur: number, type: OscillatorType, vol: number) => {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  };
  const hat = (t: number) => {
    const src = ctx.createBufferSource(); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
    src.buffer = noise; f.type = "highpass"; f.frequency.value = 7000;
    g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(f); f.connect(g); g.connect(master); src.start(t);
  };

  let step = 0;
  let next = ctx.currentTime + 0.1;
  const timer = setInterval(() => {
    while (next < ctx.currentTime + 0.3) {
      const bar = Math.floor(step / 8);
      const m = MELODY[step];
      if (m) tone(next, mtof(m), EIGHTH * 1.6, "triangle", 0.5);
      if (step % 8 === 0 || step % 8 === 4) tone(next, mtof(BASS[bar]), EIGHTH * 3.5, "sine", 0.7);
      if (step % 8 === 2 || step % 8 === 6) tone(next, mtof(BASS[bar] + 12 + 4), EIGHTH * 0.9, "square", 0.05);
      if (step % 2 === 1) hat(next);
      next += EIGHTH;
      step = (step + 1) % 32;
    }
  }, 100);
  return { ctx, timer };
}

export default function MusicToggle() {
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const eng = useRef<Engine | null>(null);

  function start() {
    if (!eng.current) eng.current = createEngine();
    else void eng.current.ctx.resume();
  }

  useEffect(() => {
    let m = false;
    try { m = localStorage.getItem("rg-muted") === "1"; } catch {}
    mutedRef.current = m; setMuted(m);
    // Los navegadores exigen un toque del usuario antes de reproducir audio.
    const kick = (e: Event) => {
      if ((e.target as HTMLElement | null)?.closest?.("[data-music-btn]")) return;
      if (!mutedRef.current) start();
    };
    window.addEventListener("pointerdown", kick, { once: true });
    window.addEventListener("keydown", kick, { once: true });
    return () => {
      window.removeEventListener("pointerdown", kick);
      window.removeEventListener("keydown", kick);
      if (eng.current) { clearInterval(eng.current.timer); void eng.current.ctx.close(); eng.current = null; }
    };
  }, []);

  function toggle() {
    if (!eng.current && !mutedRef.current) { start(); return; }
    const next = !mutedRef.current;
    mutedRef.current = next; setMuted(next);
    try { localStorage.setItem("rg-muted", next ? "1" : "0"); } catch {}
    if (next) void eng.current?.ctx.suspend(); else start();
  }

  return (
    <button data-music-btn onClick={toggle} aria-label={muted ? "Activar música" : "Silenciar música"} title={muted ? "Activar música" : "Silenciar música"}
      className="glass fixed bottom-24 left-4 z-50 flex items-center gap-2 rounded-full px-4 py-3 text-sm font-bold text-white shadow-lg">
      <span className="text-lg">{muted ? "🔇" : "🔊"}</span><span>{muted ? "Música off" : "Música"}</span>
    </button>
  );
}
