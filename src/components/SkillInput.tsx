"use client";
import { useState } from "react";
import { SKILL_MAX_WORDS, parseSkills } from "@/lib/cv";

/** حقل المهارات: الفاصلة العربية أو الإنجليزية أو Enter تفصل المهارات، وكل مهارة 5 كلمات بحد أقصى */
export default function SkillInput({ existing, onAdd }: { existing: string[]; onAdd: (skills: string[]) => void }) {
  const [v, setV] = useState("");
  const { skills, tooLong } = parseSkills(v);
  const short = (s: string) => (s.length > 40 ? s.slice(0, 40) + "…" : s);
  const add = () => {
    if (tooLong || skills.length === 0) return;
    const have = new Set(existing.map((x) => x.trim().toLowerCase()));
    const fresh = skills.filter((s, i) => !have.has(s.toLowerCase()) && skills.findIndex((y) => y.toLowerCase() === s.toLowerCase()) === i);
    if (fresh.length) onAdd(fresh);
    setV("");
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <form onSubmit={(e) => { e.preventDefault(); add(); }} style={{ display: "flex", gap: 10 }}>
        <input className="fd" style={{ flex: 1, minWidth: 0, borderColor: tooLong ? "#E5867A" : undefined }} value={v} onChange={(e) => setV(e.target.value)}
          placeholder="مهارة جديدة، أو عدة مهارات بينها فاصلة" aria-label="مهارة جديدة" aria-invalid={!!tooLong} aria-describedby="skill-hint" />
        <button className="bt b1 sg" type="submit" disabled={!!tooLong || skills.length === 0}>{skills.length > 1 ? `إضافة ${skills.length}` : "إضافة"}</button>
      </form>
      <small id="skill-hint" role={tooLong ? "alert" : undefined} style={{ fontSize: 13, lineHeight: 1.6, color: tooLong ? "#E5867A" : "var(--mut)" }}>
        {tooLong
          ? <>«<bdi>{short(tooLong)}</bdi>» أطول من {SKILL_MAX_WORDS} كلمات. افصل بين المهارات بالفاصلة (<bdi>،</bdi>) أو (<bdi dir="ltr">,</bdi>).</>
          : <>المهارة الوحدة {SKILL_MAX_WORDS} كلمات بحد أقصى. افصل بين المهارات بالفاصلة (<bdi>،</bdi>) أو (<bdi dir="ltr">,</bdi>) أو اضغط Enter.</>}
      </small>
    </div>
  );
}
