"use client";
// use-client: écoute les appuis du visiteur (souris, doigt) pour retarder l'affichage d'une erreur.

// Quitter un champ en cliquant sur une case affichait l'erreur du champ PENDANT
// l'appui : le message poussait la case vers le bas, le relâchement tombait à
// côté et la case restait vide. Ici, l'action demandée pendant un appui attend
// la fin du clic. Au clavier, elle part tout de suite.

import * as React from "react";

/** Délai de secours quand l'appui ne finit pas par un clic (glissement, sélection de texte). */
export const SECOURS_SANS_CLIC_MS = 350;

export function useApresLeClic(): (action: () => void) => void {
  const appui = React.useRef(false);
  const enAttente = React.useRef<Array<() => void>>([]);

  React.useEffect(() => {
    let minuteur: number | undefined;
    const finir = () => {
      appui.current = false;
      const actions = enAttente.current;
      enAttente.current = [];
      for (const action of actions) action();
    };
    const finirDans = (ms: number) => {
      window.clearTimeout(minuteur);
      minuteur = window.setTimeout(finir, ms);
    };
    const debut = () => {
      window.clearTimeout(minuteur);
      appui.current = true;
    };
    // Au doigt, le navigateur retire le focus APRÈS `pointerup`, juste avant `click`.
    const relache = () => finirDans(SECOURS_SANS_CLIC_MS);
    const clic = () => finirDans(0);

    document.addEventListener("pointerdown", debut, true);
    document.addEventListener("pointerup", relache, true);
    document.addEventListener("pointercancel", relache, true);
    document.addEventListener("click", clic, true);
    return () => {
      window.clearTimeout(minuteur);
      enAttente.current = [];
      document.removeEventListener("pointerdown", debut, true);
      document.removeEventListener("pointerup", relache, true);
      document.removeEventListener("pointercancel", relache, true);
      document.removeEventListener("click", clic, true);
    };
  }, []);

  return React.useCallback((action: () => void) => {
    if (appui.current) enAttente.current.push(action);
    else action();
  }, []);
}
