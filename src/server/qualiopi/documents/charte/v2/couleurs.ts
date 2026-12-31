/**
 * Charte v2 (refonte 2027) — couleurs des PDF.
 *
 * Source de vérité : `docs/charte/CHARTE-AXION-IA-COM.md` (§ 13.3 et 13.4). Contrairement à la v1
 * (palette propre, gelée, qui contient du bleu), TOUTES les valeurs sont LUES dans `COULEURS_MARQUE`
 * (`src/lib/brand/couleurs-marque.ts`, comparé à `globals.css` par un test de parité) : changer la
 * charte change le jeton, jamais ce fichier. `couleurs.spec.ts` vérifie la parité et l'absence de bleu.
 *
 * ⛔ Aucun bleu : le bleu `primary` du site n'est jamais une couleur de marque. Il n'est donc
 * volontairement PAS relu ici.
 *
 * Module neuf, non gelé tant qu'aucune pièce signée ne s'y appuie (la bascule, pièce par pièce,
 * archivera l'ancienne version et figera ce dossier à son tour).
 */

import { COULEURS_MARQUE as M } from "@/lib/brand/couleurs-marque";

export const CHARTE2_COULEURS = {
  /** Fond de page : ivoire. */
  fond: M.bg,
  /** Fond des cartes et des zones de saisie. */
  papier: M.paper,
  /** Encadrés « sable ». */
  sable: M.sand,
  /** Filets, bordures de cartes. */
  sableProfond: M["sand-deep"],
  /** Encadrés « pêche » et bandeau du total. */
  peche: M["terracotta-soft"],
  /** Orange brique : liseré, surtitres, total. */
  brique: M.terracotta,
  /** Brique foncée : texte brique posé sur sable ou pêche (contraste). */
  briqueProfonde: M["terracotta-deep"],
  /** Mocha : fond de couverture et de bloc sombre. */
  mocha: M.mocha,
  /** Texte clair sur mocha. */
  mochaTexte: M["mocha-fg"],
  /** Texte courant. */
  texte: M.fg,
  /** Texte secondaire (libellés, légendes, pied). */
  doux: M["fg-soft"],
  /** Bordure forte (cadre de signature). */
  bordureForte: M["border-strong"],
  /** Touches vives de la couverture (charte § 5.2). Safran : surtitre sur mocha et décor. */
  safran: M["pep-safran"],
  /** Braise : décor SEULEMENT (trait ondulé, disque), jamais une couleur de texte. */
  braise: M["pep-braise"],
  /** Pêche vive : décor. */
  pecheVive: M["pep-peche"],
} as const;

export type JetonCharte2 = keyof typeof CHARTE2_COULEURS;

/**
 * Couples texte / fond réellement posés par les composants. `couleurs.spec.ts` exige un contraste
 * d'au moins 4,5 pour chacun. Un composant qui pose un nouveau couple doit l'ajouter ici.
 */
export const CHARTE2_COUPLES_TEXTE: ReadonlyArray<{
  readonly nom: string;
  readonly texte: string;
  readonly fond: string;
}> = [
  { nom: "texte sur page", texte: CHARTE2_COULEURS.texte, fond: CHARTE2_COULEURS.fond },
  { nom: "texte sur carte", texte: CHARTE2_COULEURS.texte, fond: CHARTE2_COULEURS.papier },
  { nom: "texte sur sable", texte: CHARTE2_COULEURS.texte, fond: CHARTE2_COULEURS.sable },
  { nom: "texte sur pêche", texte: CHARTE2_COULEURS.texte, fond: CHARTE2_COULEURS.peche },
  { nom: "secondaire sur page", texte: CHARTE2_COULEURS.doux, fond: CHARTE2_COULEURS.fond },
  { nom: "secondaire sur carte", texte: CHARTE2_COULEURS.doux, fond: CHARTE2_COULEURS.papier },
  { nom: "secondaire sur sable", texte: CHARTE2_COULEURS.doux, fond: CHARTE2_COULEURS.sable },
  { nom: "brique sur page", texte: CHARTE2_COULEURS.brique, fond: CHARTE2_COULEURS.fond },
  { nom: "brique sur carte", texte: CHARTE2_COULEURS.brique, fond: CHARTE2_COULEURS.papier },
  {
    nom: "brique foncée sur pêche",
    texte: CHARTE2_COULEURS.briqueProfonde,
    fond: CHARTE2_COULEURS.peche,
  },
  {
    nom: "brique foncée sur page",
    texte: CHARTE2_COULEURS.briqueProfonde,
    fond: CHARTE2_COULEURS.fond,
  },
  { nom: "clair sur mocha", texte: CHARTE2_COULEURS.mochaTexte, fond: CHARTE2_COULEURS.mocha },
  { nom: "safran sur mocha", texte: CHARTE2_COULEURS.safran, fond: CHARTE2_COULEURS.mocha },
  { nom: "sable sur mocha", texte: CHARTE2_COULEURS.sableProfond, fond: CHARTE2_COULEURS.mocha },
];
