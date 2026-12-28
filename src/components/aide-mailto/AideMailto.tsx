"use client";
// use-client: écoute les clics du document, impossible côté serveur.

import { useEffect } from "react";
import { usePathname } from "next/navigation";

import { pageEstConsoleAdmin } from "@/lib/analytics/routes-privees";

/**
 * Sans messagerie réglée sur l'appareil, un lien `mailto:` ne fait rien de visible. Cette
 * écoute, posée sur les pages publiques seulement, affiche un petit panneau en plus (le lien
 * garde son comportement). Le panneau n'est chargé qu'au premier clic.
 */
export function AideMailto(): null {
  const pathname = usePathname();

  useEffect(() => {
    let fermer: (() => void) | undefined;
    let actif = true;
    const auClic = (e: MouseEvent) => {
      const lien = (e.target as Element | null)?.closest?.('a[href^="mailto:"]');
      // Sans adresse (`mailto:?subject=…`, partage d'article) : rien à proposer.
      if (!(lien instanceof HTMLAnchorElement)) return;
      if (/^mailto:(\?|$)/.test(lien.getAttribute("href") ?? "")) return;
      if (pageEstConsoleAdmin(window.location.pathname)) return;
      // Seconde protection : la coquille de la console, quel que soit le chemin.
      if (lien.closest(".cc-app")) return;
      void import("./panneau").then(
        (m) => {
          if (actif) fermer = m.ouvrirPanneau(lien);
        },
        () => {
          /* morceau introuvable (mise en ligne en cours) : le lien reste un lien. */
        },
      );
    };
    // En capture : un composant qui arrête la propagation ne masque pas le clic.
    document.addEventListener("click", auClic, true);
    return () => {
      actif = false;
      document.removeEventListener("click", auClic, true);
      fermer?.();
    };
  }, [pathname]);

  return null;
}
