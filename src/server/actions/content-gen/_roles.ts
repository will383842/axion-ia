/**
 * Content Generator — refus du rôle « editor » par un RETOUR (et non une erreur levée).
 *
 * Next masque le texte d'une erreur levée par une Server Action : l'utilisateur ne voit
 * qu'un écran d'erreur générique. Les actions sensibles (plafonds de dépense, coupe-circuit,
 * suppressions, policies) renvoient donc `{ ok: false, message }` en français.
 *
 * Fichier SANS "use server" : il exporte une constante, interdite dans un module d'actions.
 */

import type { AvertissementDepense } from "@/server/content-gen/campaigns/confirmation-depense";

export type ResultatAction =
  | { readonly ok: true; readonly message?: string }
  | {
      readonly ok: false;
      readonly message: string;
      /** Dépense à confirmer avant de recommencer (le coût ne refuse jamais). */
      readonly confirmation?: AvertissementDepense | null;
      /** « Publier quand même » : la liste des problèmes de contenu qui ont motivé le refus. */
      readonly problemes?: ReadonlyArray<string>;
    };

export const MESSAGE_RESERVE_ADMIN = "Réservé aux administrateurs.";

/** `{ ok:false, … }` si le rôle est « editor », sinon `null` (l'appelant continue). */
export function refusEditeur(role: string | undefined): { ok: false; message: string } | null {
  return role === "editor" ? { ok: false, message: MESSAGE_RESERVE_ADMIN } : null;
}

/** Codes d'erreur de validation des réglages → phrase française lisible. */
const MESSAGES_REGLAGES: Record<string, string> = {
  concurrency_range: "La concurrence des workers doit être comprise entre 1 et 20.",
  retry_range: "Le nombre de tentatives doit être compris entre 0 et 10.",
  type_unknown: "Un type de contenu est inconnu.",
  target_range: "Chaque objectif quotidien doit être compris entre 0 et 100.",
  total_per_type_too_high: "Le total des objectifs quotidiens ne peut pas dépasser 500.",
  max_publish_range: "Le plafond de publications par jour doit être un entier entre 1 et 1000.",
  score_range: "Le score minimal doit être compris entre 0 et 100.",
  plagiat_internal_range: "Le seuil de plagiat interne doit être compris entre 0 et 1.",
  plagiat_rss_range: "Le seuil de plagiat RSS doit être compris entre 0 et 1.",
  retention_range: "La rétention doit être comprise entre 1 et 730 jours.",
  llms_txt_too_long: "Le texte est trop long (50 000 caractères au maximum).",
  min_score_range: "Le seuil minimal doit être compris entre 0 et 100.",
  target_must_be_higher: "Le score cible doit être supérieur au seuil minimal.",
  max_attempts_range: "Le nombre d'essais automatiques doit être compris entre 0 et 5.",
  budget_range: "Le budget mensuel doit être compris entre 0 et 5 000 $.",
  min_words_range: "Le nombre minimal de mots doit être compris entre 10 et 500.",
  ctr_range: "Le seuil de CTR doit être compris entre 0 et 20.",
  sum_must_be_100: "La somme des pourcentages doit faire 100.",
};

export const MESSAGE_VALEURS_INVALIDES = "Valeurs invalides : vérifiez les champs du formulaire.";

/** Phrase française pour une erreur de réglage connue ; `null` si l'erreur est inattendue. */
export function messageReglage(e: unknown): string | null {
  return e instanceof Error ? (MESSAGES_REGLAGES[e.message] ?? null) : null;
}

/**
 * Phrase française pour une erreur levée par une action (limite de débit, session, accès…).
 * Sert aux écrans qui attrapent l'erreur pour la montrer sans perdre la saisie.
 */
export function traduireErreurAction(e: unknown): string {
  const brut = e instanceof Error ? e.message : "";
  const connu = messageReglage(e);
  if (connu) return connu;
  if (brut.startsWith("rate_limited")) {
    return "Trop d'actions en peu de temps : patientez une minute puis réessayez.";
  }
  if (brut === "unauthorized") return "Votre session a expiré : reconnectez-vous.";
  if (brut === "forbidden") return MESSAGE_RESERVE_ADMIN;
  if (
    brut === "article_not_found" ||
    brut === "campaign_not_found" ||
    brut === "source_not_found"
  ) {
    return "Cet élément n'existe plus : rechargez la page.";
  }
  if (brut === "campaign_titres_fixes") {
    return "Le nombre d'articles de cette campagne suit sa liste de titres.";
  }
  if (brut === "campaign_changed") {
    return "La campagne a changé entre-temps, rechargez la page.";
  }
  return "L'opération a échoué. Réessayez ; si le problème persiste, prévenez l'équipe technique.";
}
