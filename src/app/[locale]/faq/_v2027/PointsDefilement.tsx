"use client";
// use-client: points de carrousel liés au défilement

/**
 * Points d'avancement sous une rangée qui défile au téléphone (maquettes 24-faq et 26-aiact) : un point par carte, le
 * point actif suit le défilement. Décoratifs (`aria-hidden`) ; cachés dès 768 px (règle CSS), quand la rangée est une grille.
 */
import { useEffect, useState } from "react";

export function PointsDefilement({
  cible,
  n,
  forme = "rond",
}: {
  cible: string;
  n: number;
  /** « rond » : points (hub) ; « pilule » : le point actif s'allonge (page AI Act). */
  forme?: "rond" | "pilule";
}) {
  const [actif, setActif] = useState(0);

  useEffect(() => {
    const c = document.querySelector<HTMLElement>(cible);
    if (!c) return;
    const maj = () => {
      const w = c.scrollWidth - c.clientWidth;
      setActif(w > 0 ? Math.round((c.scrollLeft / w) * (n - 1)) : 0);
    };
    c.addEventListener("scroll", maj, { passive: true });
    maj();
    return () => c.removeEventListener("scroll", maj);
  }, [cible, n]);

  return (
    <div className={forme === "pilule" ? "fq-pts fq-pts--pilule" : "fq-pts"} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={i === actif ? "on" : undefined} />
      ))}
    </div>
  );
}
