/**
 * Avenant « Demandes reçues par votre page » (E9a) — règles PURES de l'acceptation : la case, les messages
 * de refus, la forme de la preuve. Module sans import serveur.
 */

import { MESSAGE_SIGNATURE_EMPRUNT } from "../emprunt/message-signature";

/** La case de l'acceptation, mot pour mot. */
export const CASE_AVENANT_PAGE = {
  cle: "avenant_page_lu_accepte",
  texte: "J'ai lu cet avenant et je l'accepte.",
} as const;

/** Phrase placée au-dessus du texte : l'avenant est facultatif et refuser n'a aucune conséquence. */
export const PHRASE_FACULTATIF_AVENANT_PAGE =
  "Cet avenant est facultatif. Ne pas l'accepter n'a aucune conséquence : votre page reste en ligne et votre contrat ne change pas.";

export type RefusAvenantPage =
  | "non_eligible"
  | "rien_a_accepter"
  | "case"
  | "texte_modifie"
  | "statut_final"
  | "signature_emprunt";

export const LIBELLE_REFUS_AVENANT_PAGE: Readonly<Record<RefusAvenantPage, string>> = {
  non_eligible: "Cet avenant n'est plus disponible pour votre contrat.",
  rien_a_accepter: "Aucun avenant ne vous est actuellement proposé.",
  case: "Cochez la case avant d'accepter.",
  texte_modifie:
    "Le texte de l'avenant a été mis à jour depuis l'affichage de cette page. Rechargez la page, relisez-le, puis acceptez.",
  statut_final: "Vous avez déjà répondu à cet avenant.",
  // « Voir en tant que » sur un apporteur réel (décision de Will, N1, 2026-12-11).
  signature_emprunt: MESSAGE_SIGNATURE_EMPRUNT,
};

/** La preuve d'acceptation rangée dans `team_page_avenants.preuve` (IP hachée, navigateur, case, empreintes). */
export interface PreuveAvenantPage {
  /** Clé de la case cochée. */
  case: typeof CASE_AVENANT_PAGE.cle;
  /** Empreinte de l'IP (`hashIp`), jamais l'IP en clair. */
  ipHash: string | null;
  /** Navigateur résumé (« Chrome sur Android »), jamais l'agent complet. */
  navigateur: string | null;
  /** Instant de l'acceptation, ISO 8601 (UTC). */
  accepteAt: string;
  /** SHA-256 du texte de la proposition, celui que la personne a lu. */
  texteSha256: string;
  /** Le texte REMPLI au clic (date d'acceptation et empreinte comprises), figé. */
  texteRempli: string;
  /** SHA-256 du `texteRempli`. */
  texteRempliSha256: string;
  version: string;
}
