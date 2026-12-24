"use client";
// use-client: minuterie et état de l'aperçu calculé par le serveur.

import { useEffect, useState } from "react";

/**
 * Aperçu vif (modèle du composeur des demandes, PR 3580) : recalculé 600 ms après la dernière
 * modification. Un résultat ne vaut que pour la saisie (`cle`) qui l'a demandé : tant que la
 * saisie diffère, on rend `null` (« en préparation »), jamais un ancien aperçu.
 *
 * `cle === null` : rien à montrer. `charger` lit ses arguments dans la clé.
 */
export function useApercuVif<T>(
  cle: string | null,
  charger: (cle: string) => Promise<T>,
): { resultat: T | null; enEchec: boolean } {
  const [rendu, setRendu] = useState<{ cle: string; resultat: T | null } | null>(null);
  useEffect(() => {
    if (cle === null) return;
    let annule = false;
    const minuterie = setTimeout(async () => {
      let resultat: T | null = null;
      try {
        resultat = await charger(cle);
      } catch {
        resultat = null;
      }
      if (!annule) setRendu({ cle, resultat });
    }, 600);
    return () => {
      annule = true;
      clearTimeout(minuterie);
    };
    // `charger` est une fonction de module : sa référence ne change pas.
  }, [cle, charger]);
  const aJour = rendu !== null && rendu.cle === cle;
  return {
    resultat: aJour ? rendu.resultat : null,
    enEchec: aJour && rendu.resultat === null,
  };
}
