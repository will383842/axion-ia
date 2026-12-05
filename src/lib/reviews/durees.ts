// Durées de conservation des avis (lot L12 ; plan « Avis » §6.12, recommandation exécutée).
// Fichier PUR : aucune base, aucun `server-only` (relu par le worker et par les tests).
//
// ⛔ Règle cardinale : un avis PUBLIÉ n'est jamais supprimé par une durée. Seules trois choses
// partent : une invitation sans avis (6 mois), un avis jamais publié (12 mois), et l'adresse de
// contact d'un avis publié (12 mois après sa première publication).

/** Une invitation (lien, adresse, prénom) est supprimée 6 mois après sa création. */
export const DUREE_INVITATION_MOIS = 6;
/** Un avis JAMAIS publié (en attente, refusé, masqué ou archivé sans publication) : 12 mois. */
export const DUREE_AVIS_NON_PUBLIE_MOIS = 12;
/** L'adresse e-mail de contact d'un avis publié est effacée 12 mois après sa première publication. */
export const DUREE_EMAIL_CONTACT_APRES_PUBLICATION_MOIS = 12;
/** Un avis publié reste affiché 5 ans après la date de l'expérience, puis passe « archivé ». */
export const DUREE_AFFICHAGE_ANS = 5;

/** Même mois, même jour, N mois plus tôt (UTC ; le 31 reste dans le mois cible). */
export function moinsMois(d: Date, mois: number): Date {
  const r = new Date(d.getTime());
  const jour = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() - mois);
  const dernier = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(jour, dernier));
  return r;
}

/** Date limite : tout ce qui a été créé AVANT est échu pour la durée donnée. */
export function limiteEcheance(maintenant: Date, mois: number): Date {
  return moinsMois(maintenant, mois);
}

/** Avis publié dont la date de l'expérience date de plus de 5 ans (à archiver, jamais à supprimer). */
export function aArchiverApresCinqAns(dateExperience: Date | null, maintenant: Date): boolean {
  if (!dateExperience) return false; // dans le doute, on garde l'affichage
  return dateExperience.getTime() < limiteEcheance(maintenant, DUREE_AFFICHAGE_ANS * 12).getTime();
}
