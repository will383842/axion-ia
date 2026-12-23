// Fiche locale par département (LOCAL-2) : règles pures de la tâche (sans Prisma ni Redis).

import type { EtatFiche } from "./stockage";

/** Après trois essais manqués, la fiche reste en brouillon : un humain décide (`--etat`). */
export const ESSAIS_MAX = 3;
/** Délai avant un nouvel essai après un échec. */
export const JOURS_AVANT_NOUVEL_ESSAI = 7;

export type IssueFiche =
  | "eteint"
  | "code_invalide"
  | "deja_publiee"
  | "archivee"
  | "essais_epuises"
  | "essai_pas_encore_du"
  | "verrou_tenu"
  | "deja_publiee_apres_verrou"
  | "plafond_absent"
  | "plafond_jour"
  | "plafond_mois"
  | "cles_indisponibles"
  | "publiee"
  | "brouillon"
  | "erreur_appel"
  | "ecriture_refusee"
  | "panne";

/** Décision prise sur l'état lu : `null` = on peut chercher. Pure, partagée avec le filet quotidien. */
export function raisonDeNePasChercher(etat: EtatFiche | null, maintenant: Date): IssueFiche | null {
  if (!etat) return null;
  if (etat.statut === "published") return "deja_publiee";
  if (etat.statut === "archived") return "archivee";
  // Brouillon dont la fiche est illisible : le compteur d'essais est perdu, un humain décide.
  if (!etat.fiche) return "essais_epuises";
  const c = etat.fiche.controle;
  if (c.essais >= ESSAIS_MAX) return "essais_epuises";
  if (c.prochainEssaiLe && new Date(c.prochainEssaiLe).getTime() > maintenant.getTime()) {
    return "essai_pas_encore_du";
  }
  return null;
}
