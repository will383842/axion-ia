"use client";
// use-client: chargement différé de l'îlot de zoom à la première interaction (effets, observateur, état).
/**
 * Charge l'îlot de zoom à la première interaction (appui, focus, clavier) ou à l'arrivée de la carte dans l'écran.
 * Avant cela, il ne rend rien : le rendu serveur est la vue d'ensemble, sans décalage de mise en page (CLS 0).
 * Sans JavaScript : la carte reste telle que le serveur l'a rendue, et la liste par région reste le repli.
 */
import { Fragment, createElement, useCallback, useState, type ComponentType } from "react";

import type { PointZoom } from "./zoom-logique";

export interface PropsIlotZoom {
  points: ReadonlyArray<PointZoom>;
  ancreListes?: string | undefined;
  pageListes?: string | undefined;
}

/**
 * Ce composant est recopié dans le code de chaque page à carte : le garder court (cliquet de poids public).
 * Il ne garde que les écoutes, posées tout de suite pour ne perdre aucune interaction ; l'observateur et le
 * chargement sont dans `attendre-carte.ts`, un fichier partagé. `createElement` plutôt que JSX : même HTML, plus court.
 */
export function ChargeurZoom(props: PropsIlotZoom) {
  const [Ilot, setIlot] = useState<ComponentType<PropsIlotZoom> | null>(null);

  // Appelée au montage ; la fonction rendue l'est au démontage (nettoyage de ref, React 19).
  const ancre = useCallback((repere: HTMLElement) => {
    // L'ancre est toujours rendue dans le cadre de la carte (`CarteFranceUnique`).
    const cadre = repere.parentElement!;
    const ecoute = new AbortController();
    // Morceau injoignable (réseau coupé) : les écoutes restent posées, le geste suivant réessaie.
    const essayer = (geste?: Event) =>
      void import("./attendre-carte")
        .then((m) => m.attendreCarte(cadre, setIlot, ecoute, geste))
        .catch(() => {});
    for (const e of ["pointerdown", "focusin", "keydown", "pointerenter"])
      cadre.addEventListener(e, essayer, { signal: ecoute.signal, passive: true });
    essayer();
    return () => ecoute.abort();
  }, []);

  return createElement(
    Fragment,
    null,
    createElement("span", { ref: ancre, hidden: true }),
    Ilot && createElement(Ilot, props),
  );
}
