"use client"; // use-client: l'image d'aperçu se charge côté navigateur (état « Préparation… » / erreur, événements load et error).

// Le CADRE d'un aperçu du kit réseaux : de la bonne taille dès le premier affichage (rapport largeur/hauteur posé :
// aucun saut de mise en page), avec « Préparation… » tant que l'image se prépare (le premier rendu peut durer
// quelques secondes), `aria-busy` jusqu'à son arrivée ; « Aperçu indisponible » si elle échoue. Très léger : un état et trois gestionnaires.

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
  texteErreur,
  echecAvantChargement = false,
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
  /** « Aperçu indisponible, actualisez la page » */
  texteErreur: string;
  /** Nouvel espace : une image refusée avant que la page soit prête dit aussi « indisponible ». */
  echecAvantChargement?: boolean | undefined;
}): React.JSX.Element {
  const [etat, setEtat] = useState<"attente" | "pret" | "erreur">("attente");
  const pret = etat === "pret";
  const image = useRef<HTMLImageElement>(null);
  // L'image a pu arriver avant l'hydratation : son `load` est alors déjà passé.
  useEffect(() => {
    const img = image.current;
    if (!img?.complete) return;
    if (img.naturalWidth > 0) setEtat("pret");
    else if (echecAvantChargement)
      img.decode().then(
        () => setEtat("pret"),
        () => setEtat("erreur"),
      );
  }, [echecAvantChargement]);
  return (
    <div
      aria-busy={etat === "attente"}
      data-cadre-apercu={etat === "attente" ? "prepare" : etat}
      className={`bg-sand relative overflow-hidden ${classe}`}
      style={{ aspectRatio: `${largeur} / ${hauteur}` }}
    >
      {pret ? null : (
        <span className="text-fg-soft absolute inset-0 grid place-items-center p-2 text-center text-[18px] font-semibold">
          {etat === "erreur" ? texteErreur : texte}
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
        onLoad={() => setEtat("pret")}
        onError={() => setEtat("erreur")}
        className={`absolute inset-0 block h-full w-full ${rond ? "rounded-full" : ""} ${etat === "erreur" ? "hidden" : ""}`}
      />
    </div>
  );
}
