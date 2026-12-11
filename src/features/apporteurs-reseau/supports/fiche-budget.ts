// Le BUDGET de hauteur d'une fiche A4 générique : ce que chaque partie demande (mm), calculé sur les textes, et ce
// qui reste. `libre >= 0` est la condition pour que rien ne déborde ni ne se superpose ; les tests la vérifient
// pour chaque fiche, et le gabarit répartit `libre` en espaces réguliers. Module PUR.

import { hauteurTexte, nbLignes } from "./fiche-mesure";
import {
  H,
  HAUTEUR_BANDEAU,
  HAUTEUR_PIED,
  L,
  LARGEUR_BLOC,
  MARGE,
  hauteurBandeEtapes,
  hauteurBandeTuiles,
  hauteurCartesFrise,
  hauteurEncadre,
  hauteurMiseEnAvant,
  largeursDuo,
  type Theme,
} from "./fiche-pdf-primitives";
import type { BlocFiche, FicheTextes } from "./types";

const PT = 72 / 25.4;
/** Espace minimal (mm) entre deux blocs de la zone libre. */
export const ESPACE_MIN = 2;
/** Corps minimal (pt) de tout texte imprimé d'une fiche. */
export const CORPS_MIN = 8.5;

type Mise = Extract<BlocFiche, { type: "mise-en-avant" }>;

/** Hauteur (mm) d'un bloc : la même estimation que celle qui dimensionne les cadres. */
export function hauteurBloc(b: BlocFiche, t: Theme, suite?: string): number {
  switch (b.type) {
    case "note": {
      const l = (b.largeur ?? LARGEUR_BLOC) - (b.pastille ? 30 : 0) - 3;
      return Math.max(
        hauteurTexte(`${b.titre ?? ""}${b.texte}`, l, 10.5, 1.3),
        b.pastille ? 7.5 : 0,
      );
    }
    case "vedette":
      return b.garantie ? 47 : 30;
    case "garantie":
      return 10 + hauteurTexte(b.phrase, LARGEUR_BLOC - 14, 12, 1.35, "gras") + 8;
    case "lignes":
      return 4 + (13 * 1.2) / PT + b.nombre * 7 + 2;
    case "test": {
      const gauche = (15 * 1.2) / PT + (10.5 * 1.2) / PT;
      const droite = b.items.reduce(
        (a, it) => a + hauteurTexte(it, LARGEUR_BLOC - 10 - 52 - 6 - 7, 10.5, 1.2, "gras"),
        0,
      );
      return 2.2 + Math.max(gauche, droite + 0.9 * (b.items.length - 1));
    }
    case "vrai-faux": {
      const lignes = b.items.reduce((a, it) => {
        const aff = nbLignes(it.affirmation, 50, t.corps, "gras");
        const rep = nbLignes(it.reponse, LARGEUR_BLOC - 6 - 1.6 - 50 - 3, t.corps);
        return a + (Math.max(aff, rep) * t.corps * 1.15) / PT + 1.2;
      }, 0);
      return (13 * 1.2) / PT + 0.8 + lignes + 0.8 * (b.items.length - 1);
    }
    case "pas": {
      const l = LARGEUR_BLOC - 8 - 9 - 3.5;
      const somme = b.items.reduce(
        (a, it) =>
          a +
          5.6 +
          hauteurTexte(it.titre, l, 11.5, 1.2, "gras") +
          0.8 +
          hauteurTexte(it.texte, l, 10.5, 1.28),
        0,
      );
      return somme + 2.6 * (b.items.length - 1);
    }
    case "duo": {
      const [lc, ls] = largeursDuo(b, t.corpsDuo);
      return Math.max(
        hauteurEncadre(b.clair, lc, t.corpsDuo),
        hauteurEncadre(b.sombre, ls, t.corpsDuo),
      );
    }
    case "mise-en-avant":
      return hauteurMiseEnAvant(b as Mise, t.hauteurAppel, suite);
  }
}

export interface BudgetFiche {
  /** Ce qui est fixé : bandeau, hero, bande de cartes, contact, pied, blocs « avant » (mm). */
  fixe: number;
  /** Les éléments de la zone libre, un par ligne (mm). */
  elements: number[];
  /** Hauteur restante une fois les éléments posés (mm) : ≥ 0 sinon la fiche déborde. */
  libre: number;
  /** Espace régulier (mm) entre éléments et aux extrémités. */
  espace: number;
}

/** Le budget d'une fiche A4 générique (le thème et le texte de la phrase du QR viennent de l'appelant). */
export function budgetFiche(
  textes: FicheTextes,
  t: Theme,
  phraseQr: string,
  hauteurContact: number = t.hauteurContact,
): BudgetFiche {
  const bande =
    t.carteStyle === "etapes"
      ? hauteurBandeEtapes(textes.cartes)
      : t.carteStyle === "frise"
        ? hauteurCartesFrise(textes.cartes, textes.hauteurCarte ?? 52) + 10
        : hauteurBandeTuiles(textes.cartes);
  const avant = textes.avant.reduce((a, b) => a + hauteurBloc(b, t), 0);
  const apporteur = textes.audience === "apporteur";
  const fixe =
    (textes.bandeau ? HAUTEUR_BANDEAU : 0) +
    t.hauteurHero +
    (textes.avant.length > 0 ? 2.2 + avant : 0) +
    bande +
    (apporteur ? 0 : hauteurContact) +
    HAUTEUR_PIED;
  const elements: number[] = [];
  for (const b of textes.apres) elements.push(hauteurBloc(b, t));
  if (textes.appel) elements.push(hauteurBloc(textes.appel, t, phraseQr));
  if (textes.bonus) elements.push(hauteurTexte(textes.bonus, L - 2 * MARGE, CORPS_MIN, 1.3));
  if (textes.mise) {
    const droite = textes.mise.droite ? (textes.mise.droite.length * 10.5 * 0.51) / PT + 4 : 0;
    const g = nbLignes(textes.mise.gauche, L - 2 * MARGE - droite, 10.5, "gras");
    elements.push((g * 10.5 * 1.2) / PT);
  }
  const libre = H - fixe - elements.reduce((a, b) => a + b, 0);
  return { fixe, elements, libre, espace: libre / (elements.length + 1) };
}
