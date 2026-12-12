"use client";

// Le CADRE d'un aperçu du kit réseaux : de la bonne taille dès le premier affichage (rapport largeur/hauteur posé :
// aucun saut de mise en page), avec « Préparation… » tant que l'image se prépare (le premier rendu peut durer
// quelques secondes), `aria-busy` jusqu'à son arrivée. Très léger : un état et trois gestionnaires.

import { useEffect, useRef, useState } from "react";

export function CadreApercu({
  src,
  alt,
  largeur,
  hauteur,
  idVisuel,
  classe,
  rond,
  texte,
}: {
  src: string;
  alt: string;
  largeur: number;
  hauteur: number;
  idVisuel: string;
  /** Largeur et bordure du cadre (les classes de l'ancienne image). */
  classe: string;
  rond: boolean;
  /** « Préparation… » */
  texte: string;
}): React.JSX.Element {
  const [pret, setPret] = useState(false);
  const image = useRef<HTMLImageElement>(null);
  // L'image a pu arriver avant l'hydratation : son `load` est alors déjà passé.
  useEffect(() => {
    if (image.current?.complete) setPret(true);
  }, []);
  return (
    <div
      aria-busy={!pret}
      data-cadre-apercu={pret ? "pret" : "prepare"}
      className={`bg-sand relative overflow-hidden ${classe}`}
      style={{ aspectRatio: `${largeur} / ${hauteur}` }}
    >
      {pret ? null : (
        <span className="text-fg-soft absolute inset-0 grid place-items-center p-2 text-center text-[18px] font-semibold">
          {texte}
        </span>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={image}
        src={src}
        alt={alt}
        width={largeur}
        height={hauteur}
        loading="lazy"
        decoding="async"
        data-apercu-visuel={idVisuel}
        onLoad={() => setPret(true)}
        onError={() => setPret(true)}
        className={`absolute inset-0 block h-full w-full ${rond ? "rounded-full" : ""}`}
      />
    </div>
  );
}
