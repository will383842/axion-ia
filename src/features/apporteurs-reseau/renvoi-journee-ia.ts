/**
 * La Journée IA n'a aucune ligne dans la grille publiée (décision du fondateur) : une phrase renvoie au
 * contrat de la personne (audit d'argent n° 7). Module pur.
 *  · signée en 2.8 ou après : annexe 1, article A1.1 ;
 *  · 2.8 apportée par un avenant : l'avenant ;
 *  · grille antérieure : hors annexe 1, article A1.7 (produits créés après la signature) ;
 *  · contrat illisible : « annexe 1 », sans numéro d'article.
 */
const DEBUT = "La Journée IA n'est pas dans cette grille";

export function renvoiJourneeIa(d: {
  contratDepuis2_8?: boolean;
  /** `articleProduitsNouveaux` du dossier. */
  articleProduitsNouveaux?: string;
}): string {
  if (d.contratDepuis2_8)
    return `${DEBUT} : son montant est à l'annexe 1 de votre contrat, article A1.1.`;
  if (d.articleProduitsNouveaux === "annexe 1, A1.8")
    return `${DEBUT} : son montant est dans votre avenant.`;
  if (d.articleProduitsNouveaux === "annexe 1, A1.7")
    return `${DEBUT}. Elle ne figure pas à l'annexe 1 de votre contrat : voyez son article A1.7, sur les produits créés après la signature.`;
  return `${DEBUT} : voyez l'annexe 1 de votre contrat.`;
}
