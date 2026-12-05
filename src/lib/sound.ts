"use client";
import { useEffect, useState } from "react";

/**
 * أصوات المحادثة: مولّدة بـ Web Audio (بدون ملفات، خفيفة جداً).
 * إرسال: نقرة صاعدة · استلام: رنّة ناعمة بنغمتين · تفكير: نبضات إلكترونية هادئة.
 * تنبيه: رسالة جديدة · نجاح: السيرة جاهزة · ظهور ثيون: صوت إلكتروني خفيف.
 * المستخدم يقدر يكتمها كلها (من الإعدادات في حسابه أو زر 🔊 في المحادثة)، ونتذكر اختياره.
 */
const KEY = "athar-sound";
let ctx: AudioContext | null = null;
// بعض الأصوات (مثل ظهور ثيون) ما تشتغل إلا بعد أول تفاعل، عشان ما نفاجئ أحد أول ما يدخل
let touched = false;
if (typeof window !== "undefined") {
  const mark = () => { touched = true; removeEventListener("pointerdown", mark, true); removeEventListener("keydown", mark, true); };
  addEventListener("pointerdown", mark, true); addEventListener("keydown", mark, true);
}
const subs = new Set<(on: boolean) => void>();

export function soundOn() {
  try { return localStorage.getItem(KEY) !== "off"; } catch { return true; }
}
export function setSoundOn(on: boolean) {
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch {}
  subs.forEach((f) => f(on));
}
export function useSoundOn(): [boolean, () => void] {
  const [on, setOn] = useState(true);
  useEffect(() => { setOn(soundOn()); subs.add(setOn); return () => { subs.delete(setOn); }; }, []);
  return [on, () => setSoundOn(!on)];
}

function ac(): AudioContext | null {
  if (typeof window === "undefined" || !soundOn()) return null;
  try {
    if (!ctx) {
      const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}

function tone(c: AudioContext, f0: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", f1?: number) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, at);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, at + dur * 0.8);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(c.destination);
  o.start(at); o.stop(at + dur + 0.02);
}

export const sfx = {
  /** إرسال رسالة المستخدم */
  send() {
    const c = ac(); if (!c) return;
    const t = c.currentTime;
    tone(c, 420, t, 0.13, 0.09, "sine", 900);
    tone(c, 1400, t + 0.07, 0.05, 0.03, "triangle");
  },
  /** استلام رد ثيون */
  recv() {
    const c = ac(); if (!c) return;
    const t = c.currentTime;
    tone(c, 988, t, 0.22, 0.07, "triangle");
    tone(c, 1480, t + 0.1, 0.32, 0.06, "sine");
  },
  /** تنبيه: رسالة جديدة من فريق أثر (أو للإدارة: رسالة من مستخدم) */
  notify() {
    const c = ac(); if (!c) return;
    const t = c.currentTime;
    tone(c, 784, t, 0.16, 0.07, "sine");
    tone(c, 1175, t + 0.13, 0.16, 0.06, "sine");
    tone(c, 1568, t + 0.26, 0.42, 0.05, "triangle");
  },
  /** نجاح: السيرة والرسالة جاهزة */
  success() {
    const c = ac(); if (!c) return;
    const t = c.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => tone(c, f, t + i * 0.09, i === 3 ? 0.6 : 0.22, 0.06, "triangle"));
    tone(c, 2093, t + 0.36, 0.5, 0.02, "sine");
  },
  /** ظهور ثيون (glitch): زقزقة إلكترونية قصيرة، بعد أول تفاعل فقط */
  appear() {
    if (!touched) return;
    const c = ac(); if (!c) return;
    const t = c.currentTime;
    tone(c, 1800, t, 0.04, 0.018, "square", 2600);
    tone(c, 900, t + 0.05, 0.04, 0.016, "square", 1400);
    tone(c, 1300, t + 0.1, 0.09, 0.02, "sine", 2200);
  },
  /** اختفاء ثيون */
  vanish() {
    if (!touched) return;
    const c = ac(); if (!c) return;
    const t = c.currentTime;
    tone(c, 1600, t, 0.12, 0.015, "square", 300);
  },
  /** نبضة تفكير واحدة */
  blip(i: number) {
    const c = ac(); if (!c) return;
    const t = c.currentTime;
    tone(c, [660, 740, 880][i % 3], t, 0.08, 0.022, "sine");
  },
};

/** يشغّل نبضات التفكير بهدوء طول ما ثيون يفكّر */
export function useThinkSound(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let i = 0;
    // نمط: ثلاث نبضات ثم سكتة (دي-دي-دي ... دي-دي-دي)
    const id = setInterval(() => { if (i % 7 < 3) sfx.blip(i % 7); i++; }, 170);
    return () => clearInterval(id);
  }, [active]);
}
