"use client";
// use-client: relit la file toutes les 60 s (router.refresh), à l'arrêt quand l'onglet est caché.

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const PERIODE_MS = 60_000;

export function RafraichirFile(): null {
  const router = useRouter();
  useEffect(() => {
    let minuteur: ReturnType<typeof setInterval> | null = null;
    const demarrer = () => {
      if (minuteur === null) minuteur = setInterval(() => router.refresh(), PERIODE_MS);
    };
    const arreter = () => {
      if (minuteur !== null) clearInterval(minuteur);
      minuteur = null;
    };
    const surVisibilite = () => {
      if (document.hidden) arreter();
      else {
        router.refresh();
        demarrer();
      }
    };
    if (!document.hidden) demarrer();
    document.addEventListener("visibilitychange", surVisibilite);
    return () => {
      arreter();
      document.removeEventListener("visibilitychange", surVisibilite);
    };
  }, [router]);
  return null;
}
