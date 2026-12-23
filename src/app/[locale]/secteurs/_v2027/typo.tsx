/**
 * Typographie des textes visibles des pages Secteurs v2027 (même règle que les maquettes, `build.py` : `nowrap_traits`) :
 * la marque « Axion-IA.com » et les mots à trait d'union ne se coupent jamais en fin de ligne. Les espaces insécables
 * avant « : ; ? ! » € % » sont déjà dans les chaînes du contenu. Composant serveur, aucun JavaScript.
 */
import type { ReactNode } from "react";

const MARQUE = "Axion-IA.com";
const TRAIT = /(?<![\p{L}\p{N}_-])([A-Za-zÀ-ÿ]+(?:-[A-Za-zÀ-ÿ’]+)+)(?![\p{L}\p{N}_-])/gu;

function motsATrait(texte: string, cle: string): ReactNode[] {
  const sortie: ReactNode[] = [];
  let dernier = 0;
  let n = 0;
  for (const m of texte.matchAll(TRAIT)) {
    const debut = m.index ?? 0;
    if (debut > dernier) sortie.push(texte.slice(dernier, debut));
    sortie.push(
      <span className="nw" key={`${cle}-t${n++}`}>
        {m[1]}
      </span>,
    );
    dernier = debut + m[0].length;
  }
  if (dernier < texte.length) sortie.push(texte.slice(dernier));
  return sortie;
}

/** Rend `texte` avec la marque et les mots à trait d'union insécables. */
export function T({ children }: { children: string }) {
  const morceaux = children.split(MARQUE);
  const sortie: ReactNode[] = [];
  morceaux.forEach((morceau, i) => {
    if (i > 0)
      sortie.push(
        <span className="nw" key={`m${i}`}>
          {MARQUE}
        </span>,
      );
    sortie.push(...motsATrait(morceau, `p${i}`));
  });
  return <>{sortie}</>;
}
