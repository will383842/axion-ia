/**
 * Pagination du pied des pièces v2027, des CGV et des guides (REFONTE-480) : « Axion-IA.com · raison
 * sociale · Page X / Y » tient sur une ligne. Le socle lui réserve 190 pt à droite de l'identité ; avec
 * une raison sociale longue, le moteur passait à la ligne et ajoutait un tiret. La pagination prend
 * alors SA ligne, sous l'identité, qui garde toute la largeur. C'est fait ICI, sur l'arbre rendu :
 * `charte/v2/composants.tsx` porte le pied des devis et factures et ne bouge pas.
 *
 * Raison sociale courte (« AXION IA SAS ») : rien ne change.
 *
 * Fonction PURE (aucun hook). NE PAS "use client".
 */

import React from "react";

/** Jusqu'à cette longueur, la raison sociale tient dans la largeur du socle. */
const RAISON_SOCIALE_COURTE = 14;

/** Le pied empilé : l'identité, puis la pagination alignée à droite. */
const PIED_EMPILE = { flexDirection: "column", alignItems: "stretch" } as const;
/** Le socle pose un interligne nul sur la pagination : la marge lui rend sa hauteur. */
const PAGINATION_PLEINE = { width: "100%", marginTop: 9 } as const;
const IDENTITE_PLEINE = { flex: 0, paddingRight: 0 } as const;

type Proprietes = {
  children?: React.ReactNode;
  style?: unknown;
  render?: unknown;
};

const estPagination = (n: React.ReactNode): boolean =>
  React.isValidElement<Proprietes>(n) && typeof n.props.render === "function";

function ajuster(noeud: React.ReactNode): React.ReactNode {
  if (Array.isArray(noeud)) return noeud.map(ajuster);
  if (!React.isValidElement<Proprietes>(noeud)) return noeud;
  if (typeof noeud.type === "function") {
    return ajuster((noeud.type as (p: unknown) => React.ReactNode)(noeud.props));
  }
  const { style, children } = noeud.props;
  if (children === undefined) return noeud;
  if (Array.isArray(children) && children.some(estPagination)) {
    const blocs = (children as React.ReactNode[]).map((enfant) => {
      if (!React.isValidElement<Proprietes>(enfant)) return enfant;
      const ajout = estPagination(enfant) ? PAGINATION_PLEINE : IDENTITE_PLEINE;
      return React.cloneElement(enfant, { style: [enfant.props.style, ajout] });
    });
    return React.cloneElement(noeud, { style: [style, PIED_EMPILE] }, ...blocs);
  }
  // Enfants repassés un à un : leurs clés d'origine sont gardées.
  return Array.isArray(children)
    ? React.cloneElement(noeud, {}, ...(children.map(ajuster) as React.ReactNode[]))
    : React.cloneElement(noeud, {}, ajuster(children));
}

/** Le même document. Raison sociale courte : il est rendu TEL QUEL. */
export function paginationSurUneLigne<T extends React.ReactElement>(
  element: T,
  raisonSociale: string,
): T {
  return raisonSociale.length <= RAISON_SOCIALE_COURTE ? element : (ajuster(element) as T);
}

/** Sur une page déjà composée : seul son pied (dernier bloc) est repris, le corps reste tel quel. */
export function piedSurUneLigne(
  page: React.ReactElement,
  raisonSociale: string,
): React.ReactElement {
  if (raisonSociale.length <= RAISON_SOCIALE_COURTE) return page;
  const element = page as React.ReactElement<{ children?: React.ReactNode }>;
  const blocs = React.Children.toArray(element.props.children);
  const pied = blocs.pop();
  return React.cloneElement(element, {}, ...blocs, ajuster(pied));
}
