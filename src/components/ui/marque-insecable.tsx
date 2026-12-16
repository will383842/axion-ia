import { Fragment, type ReactNode } from "react";

/**
 * « Axion-IA.com » ne se coupe jamais en « Axion- / IA.com » dans un titre (téléphone 390 px) : chaque
 * occurrence est posée dans un `<span class="whitespace-nowrap">`. Le texte lu, copié et indexé reste
 * identique caractère pour caractère (pas de trait d'union insécable U+2011 : il changerait le texte).
 * Un nœud qui n'est pas une chaîne est rendu tel quel. Équivalent public de `avecMarque`
 * (`@/components/equipe/marque`), dont la classe `nw` n'existe que sous `.fv4`.
 */
export function marqueInsecable(contenu: ReactNode): ReactNode {
  if (typeof contenu !== "string") return contenu;
  const morceaux = contenu.split(/(Axion-IA\.com)/g);
  if (morceaux.length === 1) return contenu;
  return morceaux.map((m, i) =>
    m === "Axion-IA.com" ? (
      <span key={i} className="whitespace-nowrap">
        {m}
      </span>
    ) : m === "" ? null : (
      <Fragment key={i}>{m}</Fragment>
    ),
  );
}
