/**
 * REFONTE-514 — espace insécable avant « ? : ; ! » : la ponctuation ne part jamais seule à la ligne.
 * Affichage seulement : ni le texte enregistré ni l'identifiant d'une question ne changent.
 */
export function insecables(texte: string): string {
  return texte.replace(/ ([?:;!])/g, "\u00a0$1");
}
