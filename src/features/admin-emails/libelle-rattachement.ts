/**
 * Dire à quoi une ligne du journal est rattachée, et où l'ouvrir.
 *
 * Une ligne d'`email_logs` porte un couple `entityType` / `entityId` brut
 * (« PresentationEntreprise », un UUID). Affiché tel quel, il ne dit rien à
 * personne ; sans lien, il oblige à recopier un identifiant dans l'URL.
 *
 * ⚠️ Le lien n'est construit QUE si l'identifiant est un UUID. Un identifiant
 * d'une autre forme ne peut pas exister dans ces colonnes (`@db.Uuid`) : c'est
 * le signe d'une ligne abîmée ou d'une clé d'une autre famille, et un lien
 * fabriqué à partir d'elle mènerait à une page d'erreur — ou pire, à la fiche
 * d'une AUTRE personne si l'identifiant était valide pour un autre modèle.
 *
 * Module PUR : ni Prisma, ni session — il se teste seul.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Rattachement {
  /** Ce qu'on écrit dans la colonne « Rattaché à ». Jamais un UUID nu. */
  libelle: string;
  /** Où l'ouvrir, ou `null` quand il n'y a rien à ouvrir. */
  lien: string | null;
}

/**
 * Le libellé et le lien d'une ligne rattachée.
 *
 * `base` est le préfixe admin (« /fr/console ») ; les chemins rendus sont
 * relatifs à lui, jamais absolus : le préfixe change d'un environnement à
 * l'autre, et un chemin figé en dur pointerait à côté.
 */
export function rattachement(
  entityType: string | null | undefined,
  entityId: string | null | undefined,
  base: string,
): Rattachement {
  if (!entityType) return { libelle: "—", lien: null };
  const id = typeof entityId === "string" && UUID.test(entityId) ? entityId : null;
  switch (entityType) {
    case "ApporteurReseau":
      return {
        libelle: "Dossier apporteur",
        lien: id === null ? null : `${base}/apporteurs/${id}`,
      };
    case "Submission":
      return {
        libelle: "Fiche contact / candidat",
        lien: id === null ? null : `${base}/contacts/messages/${id}`,
      };
    // La candidature à une offre a SON écran. Sans ce cas, la colonne « Rattaché
    // à » de la fiche d'une candidature afficherait « JobApplication » — le nom
    // technique du modèle, sur l'écran même où ces lignes sont lues.
    case "JobApplication":
      return {
        libelle: "Candidature à une offre",
        lien: id === null ? null : `${base}/contacts/candidatures/${id}`,
      };
    // L'entreprise présentée n'a pas d'écran par identifiant : la liste des
    // entreprises présentées est le seul endroit où la retrouver.
    case "PresentationEntreprise":
      return {
        libelle: "Entreprise présentée",
        lien: id === null ? null : `${base}/apporteurs/entreprises`,
      };
    case "Rencontre":
      return {
        libelle: "Rendez-vous",
        lien: id === null ? null : `${base}/rendez-vous/rencontres/${id}`,
      };
    default:
      // Famille non couverte : on nomme le type brut, sans lien — jamais un faux.
      return { libelle: entityType, lien: null };
  }
}
