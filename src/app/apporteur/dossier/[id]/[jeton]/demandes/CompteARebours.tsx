"use client";
// use-client: seul îlot de la rubrique : met à jour « (encore 3 h 12) » chaque minute (≤ 0,6 kB gz).
import { useEffect, useState } from "react";

function duree(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
}

/**
 * Le texte absolu (« jusqu'à 14 h 05 ») est rendu par le serveur. Cet îlot ne fait que rafraîchir
 * la durée restante le jour même ; il disparaît à l'échéance. `ouvertureMs` = 9 h 00 de ce jour :
 * avant l'ouverture, rien ne s'écoule.
 */
export function CompteARebours({
  finMs,
  ouvertureMs,
  initial,
}: {
  finMs: number;
  ouvertureMs: number;
  initial: string;
}) {
  const [texte, setTexte] = useState<string | null>(initial);
  useEffect(() => {
    const tic = () => {
      const maintenant = Date.now();
      const reste = Math.floor((finMs - Math.max(maintenant, ouvertureMs)) / 60_000);
      setTexte(reste > 0 ? ` (encore ${duree(reste)})` : null);
    };
    tic();
    const t = setInterval(tic, 60_000);
    return () => clearInterval(t);
  }, [finMs, ouvertureMs]);
  return texte === null ? null : <span>{texte}</span>;
}
