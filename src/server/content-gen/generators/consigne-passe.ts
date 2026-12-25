/**
 * F132 — La consigne d'un relecteur humain (« Demander des modifications », `improvementFeedback`)
 * doit arriver au modèle à CHAQUE passe de la boucle qualité, pas seulement à la première.
 *
 * Module PUR. Rend la consigne (en premier) puis le retour de la passe précédente, les parties
 * non vides jointes par une ligne vide. Sans consigne, rend le retour tel quel : le prompt d'une
 * première génération reste identique au caractère près.
 */
import { escapeLlmInput } from "../shared/prompt-input-escape";

export function consigneDePasse(
  consigne: string | undefined,
  retourPassePrecedente: string,
): string {
  return [consigne, retourPassePrecedente]
    .filter((p): p is string => typeof p === "string" && p.trim().length > 0)
    .join("\n\n");
}

/**
 * F132 — Règle « garde le titre actuel » d'une réécriture demandée par un relecteur. Pure.
 * Chaîne vide sans consigne ou sans ancien titre : le prompt d'une première génération reste
 * identique au caractère près. Titres passés par `escapeLlmInput` (ils viennent d'une sortie
 * précédente, donc de contenu non maîtrisé).
 */
export function regleTitreActuel(input: {
  readonly improvementFeedback?: string;
  readonly ancienTitre?: string;
  readonly ancienMetaTitle?: string;
}): string {
  if (!input.improvementFeedback?.trim()) return "";
  const ancienTitre = escapeLlmInput(input.ancienTitre, { maxLen: 200 });
  if (!ancienTitre) return "";
  const ancienMeta = escapeLlmInput(input.ancienMetaTitle, { maxLen: 200 });
  return `\nTitre actuel : "${ancienTitre}"${ancienMeta ? `\nmetaTitle actuel : "${ancienMeta}"` : ""}\nGarde le titre, le metaTitle et le sujet actuels, sauf si la consigne demande de les changer.\n`;
}

/**
 * F132 — Section du prompt du PLAN (appel 1 des générateurs en deux appels) : le titre, le
 * metaTitle, la réponse directe, la FAQ et le plan en sortent, donc la consigne doit y être.
 * Chaîne vide sans consigne : le prompt d'une première génération reste identique.
 * En réécriture, si l'ancien titre est connu, on le garde sauf demande contraire de la consigne.
 */
export function sectionConsignePlan(input: {
  readonly improvementFeedback?: string;
  readonly ancienTitre?: string;
  readonly ancienMetaTitle?: string;
}): string {
  const consigne = input.improvementFeedback?.trim();
  if (!consigne) return "";
  return `## Consigne de réécriture — à appliquer dans ce plan\n${consigne}\n${regleTitreActuel(input)}\n`;
}
