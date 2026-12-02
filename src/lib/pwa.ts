"use client";
import { useEffect, useState } from "react";

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
let deferred: BIP | null = null;
const subs = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as BIP; subs.forEach((f) => f()); });
  window.addEventListener("appinstalled", () => { deferred = null; subs.forEach((f) => f()); });
}

/** حالة التثبيت: هل يمكن عرض زر التثبيت، وهل الجهاز iOS، وهل التطبيق مثبّت */
export function useInstall() {
  const [, force] = useState(0);
  const [env, setEnv] = useState({ ios: false, standalone: false });
  useEffect(() => {
    const f = () => force((n) => n + 1);
    subs.add(f);
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    setEnv({ ios, standalone });
    return () => { subs.delete(f); };
  }, []);
  return {
    canPrompt: !!deferred,
    ios: env.ios,
    installed: env.standalone,
    available: !env.standalone && (!!deferred || env.ios),
    prompt: async () => { if (!deferred) return false; await deferred.prompt(); const r = await deferred.userChoice; deferred = null; return r.outcome === "accepted"; },
  };
}
