"use client";
// use-client: remonte la fenêtre en haut à chaque changement de page.
// Pure client-side : scrollTo + popstate n'existent que dans le navigateur.

/**
 * ScrollToTop — après chaque changement de pathname, la fenêtre revient à
 * scrollY = 0. Ne rend rien (return null), monté une seule fois dans le
 * layout de [locale]. Bundle impact : < 0,5 KB gz.
 *
 * Pourquoi ce composant existe (mesuré en production 2026-11) :
 *   - Next.js <Link> ne remonte PAS toujours en haut : par défaut il conserve
 *     la position si la page reste visible, sinon il aligne le haut du premier
 *     élément de page — qui passe SOUS l'en-tête collant (mesuré : arrivée sur
 *     /fr/contact à scrollY=81 depuis scrollY=9049, titre masqué).
 *   - `globals.css` pose `scroll-behavior: smooth` sur `html` : tout
 *     scrollTo(0,0) sans `behavior` devient une animation douce, interrompue
 *     par le chargement de la nouvelle page (sur téléphone, la page ne
 *     remontait pas du tout). D'où `behavior: "instant"` ici.
 *
 * Deux exceptions délibérées :
 *   - adresse avec ancre (#…) → le navigateur va à l'ancre, on ne touche rien ;
 *   - bouton Précédent/Suivant (popstate) → le navigateur restaure lui-même
 *     la position de défilement, on ne touche rien non plus.
 */

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export function ScrollToTop() {
  const pathname = usePathname();
  const precedentOuSuivant = useRef(false);
  const premierRendu = useRef(true);

  // popstate = bouton Précédent/Suivant du navigateur. L'événement part AVANT
  // la mise à jour du pathname par le routeur : le drapeau est donc déjà levé
  // quand l'effet ci-dessous se déclenche, et la restauration native du
  // défilement n'est pas écrasée.
  useEffect(() => {
    const marquer = () => {
      precedentOuSuivant.current = true;
    };
    window.addEventListener("popstate", marquer);
    return () => window.removeEventListener("popstate", marquer);
  }, []);

  useEffect(() => {
    // Montage initial : ce n'est pas un changement de page — le navigateur
    // gère déjà (nouvelle visite en haut, rechargement restauré).
    if (premierRendu.current) {
      premierRendu.current = false;
      return;
    }
    if (precedentOuSuivant.current) {
      precedentOuSuivant.current = false;
      return;
    }
    if (window.location.hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);

  return null;
}
