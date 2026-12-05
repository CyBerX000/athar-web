"use client";
import { Icon } from "./ui";
import { sfx, useSoundOn } from "@/lib/sound";

/** زر كتم/تشغيل أصوات المحادثة */
export default function SoundToggle() {
  const [on, toggle] = useSoundOn();
  return (
    <button type="button" className="bt ib" aria-pressed={on} aria-label={on ? "كتم أصوات المحادثة" : "تشغيل أصوات المحادثة"} title={on ? "كتم الأصوات" : "تشغيل الأصوات"}
      onClick={() => { toggle(); if (!on) setTimeout(sfx.recv, 30); }} style={{ color: on ? "var(--fg)" : "var(--mut)" }}>
      <Icon name={on ? "vol" : "mute"} size={18} />
    </button>
  );
}
