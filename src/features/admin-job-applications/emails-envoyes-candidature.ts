/**
 * LES E-MAILS ENVOYÉS À UNE CANDIDATURE — la lecture du bloc « E-mails envoyés »
 * de la fiche candidature à une offre.
 *
 * ── Ce que ce module ajoute à la lecture partagée ─────────────────────────
 * `lireEmailsAdressesA` écarte par défaut les lignes rattachées à
 * `JobApplication` : sur une fiche apporteur, elles feraient apparaître des mots
 * de SÉLECTION que le contrat interdit d'écrire à un apporteur
 * (docs/partners/ANTI-REQUALIFICATION.md). Ici, c'est l'inverse : ces lignes sont
 * exactement ce qu'on vient lire (accusé de réception, réponses du composeur,
 * invitation à l'échange). On lève donc l'exclusion — et SEULEMENT elle : le
 * filtre par destinataire reste, car beaucoup de lignes rattachées à une
 * candidature ne partent PAS vers elle (alerte interne, courrier à un tiers).
 *
 * ── Pourquoi les adresses, et pas seulement l'identifiant ──────────────────
 * `JobApplication.email` est CHIFFRÉ (`encryptPii`, IV aléatoire) : aucune
 * comparaison SQL n'y est possible. L'appelant passe donc l'adresse DÉJÀ
 * DÉCHIFFRÉE (celle que `getApplicationDetailAction` rend), jamais la valeur
 * brute de la colonne — une comparaison sur un chiffré ne rendrait rien, et la
 * fiche paraîtrait vide sans la moindre erreur.
 *
 * Quand la candidature a donné naissance à une fiche apporteur, l'adresse de
 * cette fiche compte aussi : la personne a pu changer d'adresse en cours de
 * route, et l'e-mail « apporteur-lien-espace » part sur la nouvelle. C'est
 * `adressesConnuesDeLaCandidature` (E1) qui les fond, déchiffrage tolérant
 * compris — on ne le réécrit pas ici.
 *
 * ── La panne se dit, elle ne casse rien ───────────────────────────────────
 * Un journal illisible rend `panne: true` avec une liste vide : l'écran écrit
 * « illisible ». Rendre la fiche impossible à ouvrir parce qu'un journal
 * d'envoi est en panne serait pire que de ne pas montrer les e-mails.
 *
 * "server-only" vient de `adresses-de-la-personne` : ces lectures manipulent des
 * adresses en clair, jamais côté client.
 */

import {
  LIMITE_EMAILS_FICHE,
  lireEmailsAdressesA,
  normaliserAdresses,
  type EmailDeLaFiche,
} from "@/features/admin-emails/emails-de-la-personne";
import { adressesConnuesDeLaCandidature } from "@/features/apporteurs-reseau/adresses-de-la-personne";

export interface EmailsEnvoyesCandidature {
  /** Du plus récent au plus ancien, bornés à la limite partagée. */
  readonly emails: EmailDeLaFiche[];
  /** La limite a mordu : l'écran doit le dire, pas couper en silence. */
  readonly tronque: boolean;
  /** Les adresses réellement lues — affichées, et proposées en filtre si on tronque. */
  readonly adresses: string[];
  /** Le journal est illisible : on le dit, on ne fait pas croire à une boîte vide. */
  readonly panne: boolean;
}

/**
 * Les e-mails partis vers cette candidature. `email` est l'adresse EN CLAIR de
 * la candidature ; `ficheApporteurId` est l'identifiant de la fiche apporteur
 * née d'elle (`ficheApporteurDeLaCandidature`), quand elle existe.
 */
export async function lireEmailsEnvoyesCandidature(input: {
  email: string | null;
  ficheApporteurId?: string | null;
  limite?: number;
}): Promise<EmailsEnvoyesCandidature> {
  const adresses = input.ficheApporteurId
    ? await adressesConnuesDeLaCandidature(input.ficheApporteurId, input.email)
    : normaliserAdresses([input.email]);
  try {
    const { emails, tronque } = await lireEmailsAdressesA(
      adresses,
      input.limite ?? LIMITE_EMAILS_FICHE,
      { inclureCandidatures: true },
    );
    return { emails, tronque, adresses, panne: false };
  } catch {
    // Silence volontaire : cf. « la panne se dit, elle ne casse rien ».
    return { emails: [], tronque: false, adresses, panne: true };
  }
}
