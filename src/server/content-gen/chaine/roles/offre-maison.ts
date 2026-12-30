/**
 * La proposition de la maison, mot pour mot, telle que le rédacteur la recopie en fin d'article :
 * prix (par jeton), remboursement écrit et sa condition, lus dans les constantes du code.
 * Les contrôles de la chaîne reconnaissent ces phrases EXACTES : le seuil du remboursement et le
 * numéro d'article des CGV ne sont pas des chiffres à sourcer. Toute variante reste contrôlée.
 * Module PUR.
 */
import { CONDITION_GARANTIE, GARANTIE_PHRASE } from "@/content/journee-ia-commun";
import { JETON_PRIX_JOURNEE_IA } from "../../brand/consigne-prix";

export const PHRASE_PRIX_OFFRE = `Prix de la Journée IA : ${JETON_PRIX_JOURNEE_IA} (TVA en sus).`;

export const PARAGRAPHE_JOURNEE_IA = `${PHRASE_PRIX_OFFRE} ${GARANTIE_PHRASE} ${CONDITION_GARANTIE}`;

/** Espaces (insécables compris) et apostrophes ramenés à une seule forme. */
export const formeOffre = (t: string): string =>
  t.replace(/\s+/g, " ").replace(/['’]/g, "’").trim();

/** Le texte sans la phrase officielle de remboursement : ce qu'il reste à contrôler. */
export function sansPhraseRemboursement(texte: string): string {
  return formeOffre(texte).split(formeOffre(GARANTIE_PHRASE)).join(" ");
}
