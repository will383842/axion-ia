/**
 * Garde « aucun chiffre inventé » pour les données économiques DÉJÀ stockées.
 *
 * Les anciennes générations (`landing-ville-economic-data`) ont demandé au modèle un nombre
 * d'établissements « plausible », estampillé « claude-knowledge:wikipedia-pretraining ».
 * Ces chiffres ne sont pas une mesure : ils ne doivent jamais être réaffichés. Seule une
 * source réelle (donnees-ouvertes.ts, ou une saisie à la main sourcée) peut porter un chiffre.
 */

const SOURCE_MODELE = /claude-knowledge|pretraining/i;

/** Vrai si la source déclarée est une connaissance du modèle, donc pas une mesure. */
export function sourceEstConnaissanceModele(source: string | undefined): boolean {
  return typeof source !== "string" || source.trim() === "" || SOURCE_MODELE.test(source);
}

interface AvecSource {
  readonly source: string;
}

/** Renvoie l'objet seulement si sa source est réelle ; sinon `undefined` (rien à afficher). */
export function seulementSiSourceReelle<T extends AvecSource>(
  valeur: T | undefined,
): T | undefined {
  if (!valeur) return undefined;
  return sourceEstConnaissanceModele(valeur.source) ? undefined : valeur;
}
