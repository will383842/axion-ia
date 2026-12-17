/**
 * Meta description d'une page service × ville.
 *
 * Avant : on coupait le `hero` à 157 caractères. Les `hero` d'une même offre partagent
 * leur début d'une ville à l'autre, donc les descriptions tronquées étaient identiques
 * (contenu dupliqué aux yeux des moteurs). On préfixe donc par le service et la ville
 * AVANT la coupe : le préfixe est propre à la page, la coupe tombe sur la fin du hero.
 * Quand deux villes portent le même nom, le département les distingue.
 */
export const LONGUEUR_MAX_DESCRIPTION = 157;

export function descriptionVilleService(args: {
  serviceName: string;
  villeName: string;
  departement?: string | undefined;
  hero: string;
  isFr: boolean;
}): string {
  const { serviceName, villeName, departement, hero, isFr } = args;
  const lieu = departement ? `${villeName} (${departement})` : villeName;
  const prefixe = isFr ? `${serviceName} à ${lieu} : ` : `${serviceName} in ${lieu}: `;
  const texte = `${prefixe}${hero}`;
  return texte.length > LONGUEUR_MAX_DESCRIPTION
    ? texte.slice(0, LONGUEUR_MAX_DESCRIPTION) + "…"
    : texte;
}
