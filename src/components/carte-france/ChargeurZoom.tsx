"use client";
// use-client: chargement différé de l'îlot de zoom à la première interaction (effets, observateur, état).
/**
 * Charge l'îlot de zoom à la première interaction (appui, focus, clavier, molette) ou à l'arrivée de la carte dans
 * l'écran. Avant cela, il ne rend rien : le rendu serveur est la vue d'ensemble, et les commandes de l'îlot sont
 * posées par-dessus la zone (position absolue) : aucun décalage de mise en page à son arrivée (CLS 0).
 * Sans JavaScript : la carte reste telle que le serveur l'a rendue, et la liste par région reste le repli.
 * À poser comme enfant direct de la ZONE de zoom (`data-zone-carte`), à côté du calque (`data-cadre-carte`).
 */
import { useEffect, useRef, useState, type ComponentType } from "react";

import type { EtiquetteVille, PointZoom } from "./zoom-logique";

export interface PropsZoomCarte {
  points: ReadonlyArray<PointZoom>;
  /** Noms de villes à montrer en zoomant (siège, grandes villes). */
  etiquettes?: ReadonlyArray<EtiquetteVille> | undefined;
  /** Ancre du volet des listes : repli d'une pastille de plusieurs villes. */
  ancreListes?: string | undefined;
}

const DECLENCHEURS = ["pointerdown", "focusin", "keydown", "pointerenter", "wheel", "touchstart"];

export function ChargeurZoom({ points, etiquettes, ancreListes }: PropsZoomCarte) {
  const ancre = useRef<HTMLSpanElement>(null);
  const [Ilot, setIlot] = useState<ComponentType<PropsZoomCarte> | null>(null);

  useEffect(() => {
    const zone = ancre.current?.parentElement;
    if (!zone) return;
    let fait = false;
    const charger = () => {
      if (fait) return;
      fait = true;
      io?.disconnect();
      for (const e of DECLENCHEURS) zone.removeEventListener(e, charger);
      void import("./ZoomCarte").then((m) => setIlot(() => m.default));
    };
    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && charger(), {
            rootMargin: "200px",
          });
    io?.observe(zone);
    for (const e of DECLENCHEURS) zone.addEventListener(e, charger, { once: true, passive: true });
    return () => {
      io?.disconnect();
      for (const e of DECLENCHEURS) zone.removeEventListener(e, charger);
    };
  }, []);

  return (
    <>
      <span ref={ancre} hidden />
      {Ilot ? <Ilot points={points} etiquettes={etiquettes} ancreListes={ancreListes} /> : null}
    </>
  );
}
