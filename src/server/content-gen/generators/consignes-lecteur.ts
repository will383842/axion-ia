/**
 * AUD-L16 : consignes « centrées lecteur » communes aux anciens générateurs d'articles
 * (blog_from_keywords, blog_from_title, comparison, guide_pilier). Une seule source.
 *
 * Ajoutées à l'envoi, après un éventuel modèle de prompt en base qui remplace la consigne
 * système. Module PUR.
 */
export const CONSIGNE_LECTEUR_DABORD =
  "Le texte sert d'abord le lecteur : il répond à sa question et l'aide à décider. UNE SEULE section, vers la fin, parle d'Axion-IA.com.";

export const CONSIGNE_IA_PAS_TOUJOURS =
  "Dites honnêtement dans quels cas l'IA n'est pas la bonne solution, ou quand il vaut mieux s'abstenir.";

export const CONSIGNE_LIMITES_ET_CONTROLE =
  "Dites les limites de ce que vous proposez et le contrôle à faire par une personne avant d'utiliser le résultat.";

const MARQUEUR = "## POUR LE LECTEUR";

export const CONSIGNES_LECTEUR = `${MARQUEUR}
- ${CONSIGNE_LECTEUR_DABORD}
- ${CONSIGNE_IA_PAS_TOUJOURS}
- ${CONSIGNE_LIMITES_ET_CONTROLE}`;

/** Ajoute le bloc à une consigne système, une seule fois. */
export function avecConsignesLecteur(prompt: string): string {
  return prompt.includes(MARQUEUR) ? prompt : `${prompt}\n\n${CONSIGNES_LECTEUR}`;
}
