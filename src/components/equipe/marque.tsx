import { Fragment, type ReactNode } from "react";

/**
 * Le nom « Axion-IA.com » ne se coupe jamais en fin de ligne (maquettes de la fiche : `<span class="nw">`).
 * Découpe le texte autour de chaque occurrence et pose la classe `nw` (`white-space:nowrap`) ; le texte
 * lu et indexé reste identique, caractère pour caractère.
 */
export function avecMarque(texte: string): ReactNode {
  const morceaux = texte.split(/(Axion-IA\.com)/g);
  if (morceaux.length === 1) return texte;
  return morceaux.map((m, i) =>
    m === "Axion-IA.com" ? (
      <span key={i} className="nw">
        {m}
      </span>
    ) : m === "" ? null : (
      <Fragment key={i}>{m}</Fragment>
    ),
  );
}

/**
 * Titre dont un mot est souligné au feutre (maquettes : `<span class="hl">mot<svg class="hlm">…`). Le texte du
 * titre reste identique ; sans le mot, le titre est rendu tel quel (avec le nom de marque insécable).
 */
export function avecSoulignement(texte: string, mot: string): ReactNode {
  const i = texte.indexOf(mot);
  if (i < 0) return avecMarque(texte);
  return (
    <>
      {avecMarque(texte.slice(0, i))}
      <span className="hl">
        {mot}
        <svg
          className="hlm"
          viewBox="0 0 200 20"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path vectorEffect="non-scaling-stroke" d="M4 12C40 6 90 16 140 9s46 2 56 3" />
        </svg>
      </span>
      {avecMarque(texte.slice(i + mot.length))}
    </>
  );
}
