"use client";
// use-client: chargement différé de l'îlot de zoom à la première interaction (effets, observateur, état).
/**
 * Charge l'îlot de zoom à la première interaction (appui, focus, clavier) ou à l'arrivée de la carte dans l'écran.
 * Avant cela, il ne rend rien : le rendu serveur est la vue d'ensemble, sans décalage de mise en page (CLS 0).
 * Sans JavaScript : la carte reste telle que le serveur l'a rendue, et la liste par région reste le repli.
 */
import { useEffect, useRef, useState, type ComponentType } from "react";

import type { PointZoom } from "./zoom-logique";

type Ilot = ComponentType<{
  points: ReadonlyArray<PointZoom>;
  ancreListes?: string | undefined;
  pageListes?: string | undefined;
}>;

export function ChargeurZoom({
  points,
  ancreListes,
  pageListes,
}: {
  points: ReadonlyArray<PointZoom>;
  ancreListes?: string | undefined;
  pageListes?: string | undefined;
}) {
  const ancre = useRef<HTMLSpanElement>(null);
  const [Ilot, setIlot] = useState<Ilot | null>(null);

  useEffect(() => {
    const cadre = ancre.current?.parentElement;
    if (!cadre) return;
    let fait = false;
    const charger = () => {
      if (fait) return;
      fait = true;
      io?.disconnect();
      for (const e of ["pointerdown", "focusin", "keydown", "pointerenter"])
        cadre.removeEventListener(e, charger);
      void import("./ZoomCarte").then((m) => setIlot(() => m.default));
    };
    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && charger(), {
            rootMargin: "200px",
          });
    io?.observe(cadre);
    for (const e of ["pointerdown", "focusin", "keydown", "pointerenter"])
      cadre.addEventListener(e, charger, { once: true, passive: true });
    return () => {
      io?.disconnect();
      for (const e of ["pointerdown", "focusin", "keydown", "pointerenter"])
        cadre.removeEventListener(e, charger);
    };
  }, []);

  return (
    <>
      <span ref={ancre} hidden />
      {Ilot ? <Ilot points={points} ancreListes={ancreListes} pageListes={pageListes} /> : null}
    </>
  );
}
