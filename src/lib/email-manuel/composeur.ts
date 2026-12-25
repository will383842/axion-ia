/**
 * Règles PURES du composeur « Envoyer un e-mail » (parcours E1) : aucune importation d'exécution,
 * utilisable par le navigateur (composeur) comme par le serveur.
 */

/** La clé tirée à l'ouverture du composeur : un double clic retrouve la même ligne. */
export const FORME_CLE_IDEMPOTENCE = /^[A-Za-z0-9_-]{16,64}$/;

/** Bornes des colonnes (`emails_manuels`). */
export const OBJET_MAX = 200;
export const CORPS_MAX = 20_000;

/** Phrase de blocage : une personne opposée ne reçoit JAMAIS d'e-mail écrit à la main (règle QD2). */
export const MESSAGE_PERSONNE_OPPOSEE =
  "Cette personne s'est opposée à nos messages. Aucun e-mail ne peut lui être envoyé.";

/** Salutation de départ, selon le tutoiement et le prénom connu. */
export function salutationDepart(prenom: string | null | undefined, tutoiement: boolean): string {
  const p = (prenom ?? "").trim();
  if (p === "") return "Bonjour,";
  return tutoiement ? `Salut ${p},` : `Bonjour ${p},`;
}

/** Nettoie un objet saisi : une seule ligne, sans retour chariot, espaces compactés. */
export function nettoyerObjet(brut: string): string {
  return brut
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Ce que le composeur affiche d'un contact de la fiche (jamais plus que nécessaire). */
export interface DestinatairePossible {
  /** Identifiant de l'ADRESSE (`client_contact_adresses.id`) : le choix se fait sur elle. */
  readonly adresseId: string;
  readonly contactId: string;
  readonly nom: string;
  readonly fonction: string | null;
  readonly prenom: string | null;
  readonly email: string;
}

export type EtatBrouillon = "brouillon" | "en_file" | "envoye" | "echec" | "retenu" | "rebondi";

export const LIBELLE_STATUT_EMAIL: Readonly<Record<EtatBrouillon, string>> = {
  brouillon: "Brouillon",
  en_file: "En cours d'envoi",
  envoye: "Envoyé",
  echec: "Échec",
  retenu: "Retenu (non envoyé)",
  rebondi: "Rebondi",
};
