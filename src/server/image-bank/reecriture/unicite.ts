// G9-11, plan §6 : unicité des fiches. Fragments de 5 mots, similarité de Jaccard
// de chaque fiche contre toutes les autres. Aucun appel réseau, aucune dépendance.

import { premierePhrase, type FicheReecrite, type Manquement } from "./controles-fiche";

export type FicheComparee = Pick<
  FicheReecrite,
  "title" | "alt" | "caption" | "description" | "aiSummary" | "metaDescription" | "faq"
> & { slug: string };

export const TAILLE_FRAGMENT = 5;

/** Au-dessus du seuil contre la fiche la plus proche : refus. */
export const SEUILS = {
  title: 0.5,
  metaDescription: 0.4,
  alt: 0.4,
  caption: 0.4,
  aiSummary: 0.35,
  description: 0.3,
  faq: 0.3,
} as const;

export type ChampCompare = keyof typeof SEUILS;

export const PART_PROPRE_MINIMALE = 0.7;
export const MOTS_DE_GABARIT = 6;

const MOTS_VIDES = new Set(
  (
    "a à au aux avec ce ces cette c d dans de des du elle en est et il ils je l la le les leur leurs " +
    "lui m mais me même mes mon n ne nos notre nous on ou où par pas pour qu que qui s sa se ses son " +
    "sur t ta te tes ton tu un une vos votre vous y"
  ).split(" "),
);

function mots(texte: string): string[] {
  return texte
    .normalize("NFC")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

export function fragments(texte: string): Set<string> {
  const utiles = mots(texte).filter((m) => !MOTS_VIDES.has(m));
  if (utiles.length === 0) return new Set();
  const nombre = Math.max(1, utiles.length - TAILLE_FRAGMENT + 1);
  return new Set(
    Array.from({ length: nombre }, (_, i) => utiles.slice(i, i + TAILLE_FRAGMENT).join(" ")),
  );
}

export function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let communs = 0;
  for (const x of a) if (b.has(x)) communs++;
  return communs / (a.size + b.size - communs);
}

function texteDuChamp(fiche: FicheComparee, champ: ChampCompare): string {
  return champ === "faq"
    ? fiche.faq.map((q) => `${q.question} ${q.reponse}`).join(" ")
    : fiche[champ];
}

const CHAMPS = Object.keys(SEUILS) as ChampCompare[];
const CHAMPS_A_GABARIT = ["description", "aiSummary", "metaDescription"] as const;

/** Les fragments de toute la fiche, champ par champ (jamais à cheval sur deux champs). */
function fragmentsDeLaFiche(fiche: FicheComparee): Set<string> {
  return new Set(CHAMPS.flatMap((c) => [...fragments(texteDuChamp(fiche, c))]));
}

/** Les mots tels qu'on les compte à la lecture : « d'Axion-IA » n'en fait qu'un. */
function motsEntiers(texte: string): string[] {
  return texte
    .normalize("NFC")
    .toLowerCase()
    .replace(/’/g, "'")
    .split(/[^\p{L}\p{N}'-]+/u)
    .filter((m) => /[\p{L}\p{N}]/u.test(m));
}

/** Suite de mots entourée d'espaces, pour chercher une ouverture à une frontière de mot. */
const suite = (texte: string): string => ` ${motsEntiers(texte).join(" ")} `;

export interface ManquementUnicite extends Manquement {
  /** La fiche la plus proche, à citer au rédacteur. */
  proche: string;
  score: number;
}

/**
 * Compare `fiche` à toutes les `autres` (la fiche elle-même, repérée par son slug,
 * est ignorée). Critère 33 de la grille, sauf le titre en double (critère 11).
 */
export function controlerUnicite(
  fiche: FicheComparee,
  autres: ReadonlyArray<FicheComparee>,
): ManquementUnicite[] {
  const voisines = autres.filter((a) => a.slug !== fiche.slug);
  const manquements: ManquementUnicite[] = [];
  const refuser = (
    champ: string,
    message: string,
    proche: string,
    score: number,
    critere = 33,
  ): void => {
    manquements.push({ critere, champ, message, proche, score });
  };

  for (const champ of CHAMPS) {
    const miens = fragments(texteDuChamp(fiche, champ));
    let proche = "";
    let score = 0;
    for (const autre of voisines) {
      const s = jaccard(miens, fragments(texteDuChamp(autre, champ)));
      if (s > score) [proche, score] = [autre.slug, s];
    }
    if (score > SEUILS[champ]) refuser(champ, "trop proche d'une autre fiche", proche, score);
  }

  const titre = suite(fiche.title);
  const ouverture = suite(premierePhrase(fiche.description));
  const questions = new Set(fiche.faq.map((q) => suite(q.question)));
  for (const autre of voisines) {
    if (suite(autre.title) === titre) refuser("title", "titre en double", autre.slug, 1, 11);
    if (suite(premierePhrase(autre.description)) === ouverture) {
      refuser("description", "première phrase en double", autre.slug, 1);
    }
    if (autre.faq.some((q) => questions.has(suite(q.question)))) {
      refuser("faq", "question de FAQ en double", autre.slug, 1);
    }
  }

  for (const champ of CHAMPS_A_GABARIT) {
    const debut = motsEntiers(fiche[champ]).slice(0, MOTS_DE_GABARIT);
    if (debut.length < MOTS_DE_GABARIT) continue;
    const gabarit = ` ${debut.join(" ")} `;
    const copie = voisines.find((a) =>
      CHAMPS.some((c) => suite(texteDuChamp(a, c)).includes(gabarit)),
    );
    if (copie) refuser(champ, "ouverture de gabarit", copie.slug, 1);
  }

  const miens = fragmentsDeLaFiche(fiche);
  const ailleurs = new Set(voisines.flatMap((a) => [...fragmentsDeLaFiche(a)]));
  const propres = [...miens].filter((f) => !ailleurs.has(f)).length;
  const part = miens.size === 0 ? 0 : propres / miens.size;
  if (part < PART_PROPRE_MINIMALE) refuser("*", "pas assez de texte propre à la fiche", "", part);

  return manquements;
}

/** Ce que le générateur compare : titre, description courte, questions de FAQ. */
export interface ChampsDoublon {
  slug?: string | null;
  title?: string | null;
  metaDescription?: string | null;
  faq?: ReadonlyArray<{ question: string }> | null;
}

/**
 * Refus d'écrire un titre, une description courte ou une question de FAQ strictement identique
 * (à la casse, la ponctuation et l'espacement près) à celui d'une autre fiche. Rend le motif,
 * ou `null`. Même normalisation que `controlerUnicite` ; copie CJS : `controlerDoublon` dans
 * `scripts/regles-fiche-images.cjs` (test de synchro).
 */
export function controlerDoublon(
  fiche: ChampsDoublon,
  autres: ReadonlyArray<ChampsDoublon>,
): string | null {
  const titre = fiche.title ? suite(fiche.title) : null;
  const courte = fiche.metaDescription ? suite(fiche.metaDescription) : null;
  const questions = new Set((fiche.faq ?? []).map((q) => suite(q.question)));
  for (const autre of autres) {
    if (fiche.slug && autre.slug === fiche.slug) continue;
    const ou = autre.slug ?? "?";
    if (titre && autre.title && suite(autre.title) === titre) {
      return `titre identique à celui de la fiche ${ou}`;
    }
    if (courte && autre.metaDescription && suite(autre.metaDescription) === courte) {
      return `description courte identique à celle de la fiche ${ou}`;
    }
    if ((autre.faq ?? []).some((q) => questions.has(suite(q.question)))) {
      return `question de FAQ identique à celle de la fiche ${ou}`;
    }
  }
  return null;
}
