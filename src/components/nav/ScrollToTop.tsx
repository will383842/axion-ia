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
 *
 * Choix assumé : un lien qui ne change que la query string (?page=2, filtres)
 * garde la position (comportement de Next.js). Suivre useSearchParams ici
 * imposerait un <Suspense> et rendrait le layout dynamique.
 */

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export function ScrollToTop() {
  const pathname = usePathname();
  const precedentOuSuivant = useRef(false);
  // Chemin déjà vu : comparer au chemin précédent (plutôt qu'un booléen
  // « premier rendu ») résiste au double montage du mode strict de React et
  // ignore les rendus qui ne changent pas de page.
  const cheminPrecedent = useRef(pathname);

  // popstate = bouton Précédent/Suivant du navigateur. L'événement part AVANT
  // la mise à jour du pathname par le routeur : le drapeau est donc déjà levé
  // quand l'effet ci-dessous se déclenche, et la restauration native du
  // défilement n'est pas écrasée.
  // Un popstate peut ne PAS changer de pathname (retour entre deux ancres ou
  // deux query strings d'une même page) : le drapeau resterait levé et ferait
  // sauter la remontée du prochain clic. Tout clic de l'utilisateur le baisse
  // donc (écouteur en capture, avant la navigation du lien).
  useEffect(() => {
    const marquer = () => {
      precedentOuSuivant.current = true;
    };
    const baisser = () => {
      precedentOuSuivant.current = false;
    };
    window.addEventListener("popstate", marquer);
    document.addEventListener("click", baisser, true);
    return () => {
      window.removeEventListener("popstate", marquer);
      document.removeEventListener("click", baisser, true);
    };
  }, []);

  useEffect(() => {
    // Même chemin (montage initial, double effet du mode strict, ou
    // changement de query string seule) : rien à faire, le navigateur gère.
    if (cheminPrecedent.current === pathname) return;
    cheminPrecedent.current = pathname;
    if (precedentOuSuivant.current) {
      precedentOuSuivant.current = false;
      return;
    }
    if (window.location.hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);

  return null;
}
