/**
 * OUTIL DE TEST (non importé par le code de production) — le texte d'une pièce v2027 est identique à
 * celui de la pièce actuelle, aux écarts permis près.
 *
 * Principe de la refonte : « aucun texte n'est réécrit par la refonte visuelle ». Chaque lot PDF
 * rend l'ancien gabarit et le nouveau avec les MÊMES données et appelle `exigerTexteIdentique`.
 *
 * Le texte est extrait par `collectPdfTextNormalized` (arbre React avant rendu, espaces compressés).
 * Les `<Text render={…}>` dynamiques (pagination) n'y figurent pas ; la liste fermée ci-dessous
 * couvre malgré tout le cas où le pied serait posé en texte statique.
 *
 * ⚠️ LISTE FERMÉE : ajouter un écart permis se fait ici, par décision relue, jamais dans un test de lot.
 */

import type React from "react";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { collectPdfTextNormalized } from "@/server/qualiopi/documents/collect-pdf-text";

export interface EcartPermis {
  readonly nom: string;
  /** Doit porter le drapeau `g` : toutes les occurrences sont retirées avant comparaison. */
  readonly motif: RegExp;
}

export const ECARTS_PERMIS: readonly EcartPermis[] = [
  {
    nom: "pied paginé v2027 « Axion-IA.com · raison sociale · Page X / Y »",
    motif: /Axion-IA\.com\s*·\s*[^·]*?\s*·\s*Page\s+\S+\s*\/\s*\S+/g,
  },
  {
    nom: "pagination seule « Page X / Y » du pied actuel",
    motif: /Page\s+\S+\s*\/\s*\S+/g,
  },
];

/**
 * REFONTE-480 (décision de Will) : en tête, « Organisme de formation » devient le slogan. Échange
 * EXACT de ce seul libellé, appliqué au texte du NOUVEAU gabarit : les titres de cadre et les
 * signatures qui disent « Organisme de formation » restent comparés tels quels.
 */
export function teteCommeAvant(texte: string): string {
  return texte.split(SLOGAN_AXION_COURT).join("Organisme de formation");
}

/** REFONTE-480 : « ≥ » manque aux polices ; ces deux libellés, et eux seuls, disent « au moins ». */
const AU_MOINS: ReadonlyArray<readonly [string, string]> = [
  ["(au moins 5 Mbit/s recommandé)", "(≥ 5 Mbit/s recommandé)"],
  ["(au moins 5 000 personnes)", "(≥ 5 000 personnes)"],
];

export function signeCommeAvant(texte: string): string {
  return AU_MOINS.reduce((t, [neuf, ancien]) => t.split(neuf).join(ancien), texte);
}

export function sansEcartsPermis(texte: string): string {
  let sortie = texte;
  for (const { motif } of ECARTS_PERMIS) sortie = sortie.replace(motif, " ");
  return sortie.replace(/\s+/g, " ").trim();
}

export interface ResultatComparaison {
  readonly identique: boolean;
  readonly ancien: string;
  readonly nouveau: string;
  /** Extrait autour de la première différence, ou `null` si identique. */
  readonly premiereDifference: string | null;
}

export function comparerTexteIdentique(
  ancien: React.ReactNode,
  nouveau: React.ReactNode,
): ResultatComparaison {
  const a = sansEcartsPermis(collectPdfTextNormalized(ancien));
  const brut = signeCommeAvant(sansEcartsPermis(collectPdfTextNormalized(nouveau)));
  // L'échange ne vaut que si la pièce actuelle ne porte pas déjà le slogan (devis, factures).
  const n = a.includes(SLOGAN_AXION_COURT) ? brut : teteCommeAvant(brut);
  if (a === n) return { identique: true, ancien: a, nouveau: n, premiereDifference: null };
  let i = 0;
  while (i < a.length && i < n.length && a[i] === n[i]) i += 1;
  const extrait = (t: string): string => t.slice(Math.max(0, i - 40), i + 60);
  return {
    identique: false,
    ancien: a,
    nouveau: n,
    premiereDifference: `à ${i} — ancien « …${extrait(a)}… » / nouveau « …${extrait(n)}… »`,
  };
}

/** Jette si les textes diffèrent hors écarts permis ; le message nomme la première différence. */
export function exigerTexteIdentique(ancien: React.ReactNode, nouveau: React.ReactNode): void {
  const r = comparerTexteIdentique(ancien, nouveau);
  if (!r.identique) {
    throw new Error(`Texte non identique ${r.premiereDifference ?? ""}`);
  }
  // Une comparaison de deux textes vides passerait pour une réussite : c'est un défaut du test.
  if (r.ancien.length === 0) {
    throw new Error("Texte vide des deux côtés : la comparaison ne prouve rien.");
  }
}
