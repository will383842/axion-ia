// UN SEUL statut par contact, à l'affichage (console Contacts, étape 2).
//
// Deux statuts se recoupaient : la colonne `Submission.status` et l'état de la réponse, déduit de
// plusieurs champs. Rien ne change en base : cette fonction pure choisit LE mot à montrer, et la
// liste comme la fiche l'appellent. Les apporteurs gardent leur propre suivi.

import type { SubmissionListItem } from "./reads";

type Faits = Pick<
  SubmissionListItem,
  "status" | "sansSuiteAt" | "archivedAt" | "lastReplyStatus" | "replyCount"
>;

export type CodeStatutAffiche =
  "sans-suite" | "archive" | "echec-envoi" | "a-traiter" | "repondu" | "traite";

export interface StatutAffiche {
  readonly code: CodeStatutAffiche;
  readonly libelle: string;
  readonly ton: "neutral" | "success" | "warning" | "destructive";
}

/**
 * « Reste à faire » : la définition de la maison, celle du badge de la barre latérale
 * (`admin-inbox/counters.ts`) et du filtre `replyStatus=unanswered` (`buildSubmissionsWhere`). Elles
 * sont écrites en Prisma ; ceci en est la forme pour une ligne déjà lue. Un test compare les trois
 * sur un même jeu de données : n'en changer aucune seule.
 */
export function attendUneReponse(s: Pick<Faits, "status" | "replyCount">): boolean {
  return s.replyCount === 0 && s.status !== "processed" && s.status !== "archived";
}

/**
 * L'ordre des lignes EST la priorité. « Sans suite » passe avant « Archivé » : les deux portent
 * `status: archived`, et une fiche écartée ne doit pas se lire comme une fiche rangée.
 *
 * Parcours B (qualifying, negotiating, converted, lost) : la console n'a jamais eu de libellé propre
 * à ces valeurs, elle montrait l'état de la réponse. C'est toujours le cas : sans réponse, le filtre
 * et le compteur les disent « à traiter », le badge aussi.
 */
export function statutAffiche(s: Faits): StatutAffiche {
  if (s.sansSuiteAt) return { code: "sans-suite", libelle: "Sans suite", ton: "neutral" };
  if (s.status === "archived" || s.archivedAt)
    return { code: "archive", libelle: "Archivé", ton: "neutral" };
  if (s.lastReplyStatus === "failed" || s.lastReplyStatus === "bounced")
    return { code: "echec-envoi", libelle: "Échec envoi", ton: "warning" };
  if (attendUneReponse(s)) return { code: "a-traiter", libelle: "À traiter", ton: "destructive" };
  if (s.replyCount > 0)
    return { code: "repondu", libelle: `Répondu (${s.replyCount})`, ton: "success" };
  // Ne reste que `processed` sans réponse. Pas de « Nouveau » ni de « En cours » : sans réponse, ces
  // fiches sont déjà « À traiter » ci-dessus.
  return { code: "traite", libelle: "Traité", ton: "success" };
}
