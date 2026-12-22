"use client";
// use-client: écoute les erreurs de chargement des vignettes, qui n'existent que dans le navigateur.
import { useEffect } from "react";

/** Attente avant le nouvel essai : une bascule de serveur se compte en secondes. */
export const ATTENTE_MS = 2500;
/** Étalement : les vignettes en erreur ne repartent pas toutes au même instant. */
export const ETALEMENT_MS = 1500;

/**
 * Redemande UNE fois chaque vignette de la grille dont le chargement a échoué (502 passager), avec la
 * même adresse. Aucun rendu, aucune requête tant que rien n'échoue. Le balayage au montage rattrape
 * les échecs antérieurs à l'hydratation ; une image différée pas encore demandée a `complete` à faux.
 */
export function RelanceImages() {
  useEffect(() => {
    const vues = new WeakSet<Element>();
    const attentes = new Set<ReturnType<typeof setTimeout>>();
    const relancer = (img: unknown) => {
      if (!(img instanceof HTMLImageElement) || !img.closest(".gg-gal") || vues.has(img)) return;
      vues.add(img);
      const id = setTimeout(
        () => {
          attentes.delete(id);
          // Réécrire `src` à l'identique relance le chargement, `srcset` compris. Jamais `srcset` :
          // Firefox ignore sa réécriture à l'identique (mesuré, version 162).
          img.setAttribute("src", img.getAttribute("src") ?? "");
        },
        ATTENTE_MS + Math.random() * ETALEMENT_MS,
      );
      attentes.add(id);
    };
    const surErreur = (e: Event) => relancer(e.target);
    // `error` ne remonte pas : écoute en phase de capture.
    document.addEventListener("error", surErreur, true);
    for (const img of document.querySelectorAll<HTMLImageElement>(".gg-gal img")) {
      if (img.complete && img.naturalWidth === 0) relancer(img);
    }
    return () => {
      document.removeEventListener("error", surErreur, true);
      attentes.forEach(clearTimeout);
    };
  }, []);
  return null;
}
