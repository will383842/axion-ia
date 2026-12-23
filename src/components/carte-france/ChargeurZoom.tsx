"use client";
// use-client: chargement différé de l'îlot de zoom à la première interaction (effets, observateur, état).
/**
 * Charge l'îlot de zoom à la première interaction (appui, focus, clavier) ou à l'arrivée de la carte dans l'écran.
 * Avant cela, il ne rend rien : le rendu serveur est la vue d'ensemble, sans décalage de mise en page (CLS 0).
 * Sans JavaScript : la carte reste telle que le serveur l'a rendue, et la liste par région reste le repli.
 */
import { useEffect, useRef, useState, type ComponentType } from "react";

import type { PointZoom } from "./zoom-logique";

interface Props {
  points: ReadonlyArray<PointZoom>;
  ancreListes?: string | undefined;
  pageListes?: string | undefined;
}

/** Ce composant est recopié dans le code de chaque page à carte : le garder court (cliquet de poids public). */
export function ChargeurZoom(props: Props) {
  const ancre = useRef<HTMLSpanElement>(null);
  const [Ilot, setIlot] = useState<ComponentType<Props> | null>(null);

  useEffect(() => {
    const cadre = ancre.current?.parentElement;
    if (!cadre) return;
    let io: IntersectionObserver | undefined;
    // Annulé au premier déclencheur ou au démontage : toutes les écoutes sont retirées d'un coup.
    const ecoute = new AbortController();
    const { signal } = ecoute;
    const arreter = () => {
      ecoute.abort();
      io?.disconnect();
    };
    const charger = () => {
      if (signal.aborted) return;
      arreter();
      void import("./ZoomCarte").then((m) => setIlot(() => m.default));
    };
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && charger(), {
        rootMargin: "200px",
      });
      io.observe(cadre);
    }
    for (const e of ["pointerdown", "focusin", "keydown", "pointerenter"])
      cadre.addEventListener(e, charger, { signal, passive: true });
    return arreter;
  }, []);

  return (
    <>
      <span ref={ancre} hidden />
      {Ilot ? <Ilot {...props} /> : null}
    </>
  );
}
