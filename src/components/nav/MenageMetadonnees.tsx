"use client";
// use-client: surveille le <head>, qui n'existe que dans le navigateur.

/**
 * MenageMetadonnees — retire du <head> le titre, la description, robots et la canonique de la
 * PREMIÈRE page quand React les y a oubliés. Ne rend rien, monté une fois dans le layout.
 *
 * Next range ses métadonnées dans un `Suspense`. Si l'on clique sur un lien interne avant que React
 * l'ait hydraté, il supprime ce `Suspense` sans savoir que ses balises ont été placées dans le
 * <head> : elles y restent, à côté de celles de la nouvelle page. Preuve, fichiers et lignes :
 * `docs/seo/ENQUETE-147-METADONNEES.md`. À retirer le jour où React ou Next corrige.
 *
 * Trois conditions, toutes nécessaires, pour retirer une balise :
 *   - elle était dans le HTML de départ et figure dans `CIBLES` (ni icône, ni feuille, ni script) ;
 *   - React ne l'a jamais prise en main (aucune clé `__reactFiber$…` sur le nœud) ;
 *   - un AUTRE <title>, tenu par React, est arrivé : les métadonnées de la page suivante sont là.
 * Si React renomme sa clé, la troisième condition n'est jamais vraie : rien n'est retiré.
 */

import { useEffect } from "react";

const CIBLES = [
  "title",
  ...["description", "keywords", "author", "robots", "googlebot"].map((n) => `meta[name="${n}"]`),
  'meta[name^="twitter:"]',
  'meta[property^="og:"]',
  'meta[property^="article:"]',
  'link[rel="canonical"]',
  'link[rel="alternate"][hreflang]',
]
  .map((s) => `head > ${s}`)
  .join();

const tenueParReact = (balise: Element) =>
  Object.keys(balise).some((cle) => cle.startsWith("__reactFiber$"));

export function MenageMetadonnees() {
  useEffect(() => {
    const deDepart = new Set(document.querySelectorAll(CIBLES));
    // Appelé avant l'affichage suivant : l'ajout des nouvelles balises et ce retrait ne se voient pas.
    const guetteur = new MutationObserver(() => {
      const suivante = [...document.querySelectorAll("head > title")].some(
        (titre) => !deDepart.has(titre) && tenueParReact(titre),
      );
      if (!suivante) return;
      // Une seule fois : les pages suivantes sont posées par React, qui les retire lui-même.
      guetteur.disconnect();
      for (const balise of deDepart) if (!tenueParReact(balise)) balise.remove();
    });
    guetteur.observe(document.head, { childList: true });
    return () => guetteur.disconnect();
  }, []);

  return null;
}
