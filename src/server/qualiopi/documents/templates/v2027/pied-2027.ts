/**
 * Pagination du pied des pièces v2027, des CGV et des guides (REFONTE-480) : « Axion-IA.com · raison
 * sociale · Page X / Y » tient sur une ligne. Le socle lui réserve 190 pt ; avec une raison sociale
 * plus longue, le moteur passait à la ligne et ajoutait un tiret. La largeur est ajustée ICI, sur
 * l'arbre rendu : `charte/v2/composants.tsx` porte le pied des devis et factures et ne bouge pas.
 *
 * Fonction PURE (aucun hook). NE PAS "use client".
 */

import React from "react";
import { SANS_COUPURE } from "../../charte/v2/texte";

const LARGEUR_SOCLE = 190;
const LARGEUR_MAX = 320;
/** Largeur moyenne d'un caractère du pied (8 pt gras), un peu large. */
const PAR_CARACTERE = 4.8;

type Proprietes = {
  children?: React.ReactNode;
  style?: unknown;
  render?: (p: { pageNumber: number; totalPages: number }) => unknown;
};

function ajuster(noeud: React.ReactNode): React.ReactNode {
  if (Array.isArray(noeud)) return noeud.map(ajuster);
  if (!React.isValidElement<Proprietes>(noeud)) return noeud;
  if (typeof noeud.type === "function") {
    return ajuster((noeud.type as (p: unknown) => React.ReactNode)(noeud.props));
  }
  const { render, style, children } = noeud.props;
  if (render) {
    const texte = String(render({ pageNumber: 100, totalPages: 100 }));
    const width = Math.min(
      LARGEUR_MAX,
      Math.max(LARGEUR_SOCLE, Math.ceil(texte.length * PAR_CARACTERE)),
    );
    return React.cloneElement(noeud, {
      style: [style, { width }],
      hyphenationCallback: SANS_COUPURE,
    } as Proprietes);
  }
  if (children === undefined) return noeud;
  // Enfants repassés un à un : leurs clés d'origine sont gardées.
  return Array.isArray(children)
    ? React.cloneElement(noeud, {}, ...(children.map(ajuster) as React.ReactNode[]))
    : React.cloneElement(noeud, {}, ajuster(children));
}

/** Jusqu'à cette longueur, la raison sociale tient dans la largeur du socle. */
const RAISON_SOCIALE_COURTE = 14;

/**
 * Le même document, pagination élargie quand la raison sociale est longue. Courte (« AXION IA SAS »),
 * le document est rendu TEL QUEL.
 */
export function paginationSurUneLigne<T extends React.ReactElement>(
  element: T,
  raisonSociale: string,
): T {
  return raisonSociale.length <= RAISON_SOCIALE_COURTE ? element : (ajuster(element) as T);
}

/** Sur une page déjà composée : seul son pied (dernier bloc) est repris, le corps reste tel quel. */
export function piedSurUneLigne(page: React.ReactElement): React.ReactElement {
  const element = page as React.ReactElement<{ children?: React.ReactNode }>;
  const blocs = React.Children.toArray(element.props.children);
  const pied = blocs.pop();
  return React.cloneElement(element, {}, ...blocs, ajuster(pied));
}
