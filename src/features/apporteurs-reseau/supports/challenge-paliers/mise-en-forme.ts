/**
 * Toute la mise en forme de l'affiche et de la fiche à plusieurs niveaux : couleurs, tailles, marches.
 * Changer l'aspect se fait ICI (le PDF et la page web de secours lisent ce fichier).
 */
import { COULEURS_MARQUE as M } from "@/lib/brand/couleurs-marque";

export const COULEURS = {
  ivoire: M.bg,
  ivoireChaud: M["mocha-fg"],
  blanc: M.paper,
  sable: M.sand,
  sableProfond: M["sand-deep"],
  mocha: M.mocha,
  brique: M.terracotta,
  briqueFonce: M["terracotta-deep"],
  peche: M["terracotta-soft"],
  texte: M.fg,
  second: M["fg-soft"],
  safran: "#ffb000",
  jaune: "#ffd27a",
} as const;

const C = COULEURS;

/** Le niveau le plus haut est toujours mis à part ; les autres alternent selon leur rang. */
export function teinteNiveau(
  rang: number,
  total: number,
): { fond: string; texte: string; montant: string } {
  if (rang === total - 1) return { fond: C.mocha, texte: C.blanc, montant: C.safran };
  if (rang === total - 2 && total > 2) return { fond: C.brique, texte: C.blanc, montant: C.blanc };
  return { fond: C.peche, texte: C.briqueFonce, montant: C.briqueFonce };
}

/** Sur l'affiche : hauteur d'une ligne de niveau et taille du montant (points), le dernier en grand. */
export function ligneNiveau(rang: number, total: number): { hauteur: number; montant: number } {
  const serre = total > 3;
  return rang === total - 1
    ? { hauteur: serre ? 46 : 58, montant: serre ? 28 : 34 }
    : { hauteur: serre ? 34 : 44, montant: serre ? 20 : 25 };
}

/** Sur la fiche : les marches montent avec le rang (elles ne sont pas à l'échelle des montants). */
export function marche(rang: number, total: number): { hauteur: number; montant: number } {
  const part = total > 1 ? rang / (total - 1) : 1;
  const base = total > 3 ? 28 : 36;
  return { hauteur: Math.round(130 + 80 * part), montant: Math.round(base + 9 * part) };
}

/** Le mot du titre écrit en italique, s'il y est. */
export function couperTitre(titre: string): [string, string, string] {
  const m = /\bprimes?\b/i.exec(titre);
  return m ? [titre.slice(0, m.index), m[0], titre.slice(m.index + m[0].length)] : [titre, "", ""];
}

/** « 3 333 € » → chiffre et signe, pour écrire le signe plus petit. */
export function couperMontant(montant: string): [string, string] {
  const m = /^(.*?)[\s ]*€$/.exec(montant);
  return m ? [m[1]!, "€"] : [montant, ""];
}

/** Un nombre ne quitte jamais le mot qui le suit : « 777 € HT », « 9 juin 2031 », « 3 Journées ». */
export const lier = (v: string): string =>
  v
    .replace(/(Journées?) (?=IA)/g, "$1\u00a0")
    .replace(/(\d(?:er)?) (?=[\p{L}\d€])/gu, "$1\u00a0")
    .replace(
      /(dès|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|€) (?=\d|HT)/gu,
      "$1\u00a0",
    );
