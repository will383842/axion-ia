// Le filtre « Statut » unique des listes de messages : il remplace « Statut » et « Statut réponse ».
//
// Cette couche TRADUIT une valeur du filtre en paramètres déjà compris par `listSubmissionsSchema` ;
// elle n'ajoute aucune requête. Une valeur = un seul des deux anciens filtres, jamais les deux :
// `replyStatus=unanswered` écrase `where.status` dans `buildSubmissionsWhere`.
//
// Dans l'adresse, le filtre écrit `?status=<valeur>`. Les anciens liens (`?status=new`,
// `?replyStatus=failed`) se lisent toujours. Module serveur : le formulaire client n'importe rien
// d'ici (zod partirait au navigateur) ; un test vérifie qu'il propose exactement ces valeurs, moins
// `VALEURS_ANCIENS_LIENS`.

import { z } from "zod";

const REPONSES = ["unanswered", "answered", "failed"] as const;
const STATUTS = ["new", "in_progress", "processed", "archived"] as const;

export const VALEURS_FILTRE_STATUT = ["all", ...REPONSES, ...STATUTS] as const;
/** Lues dans les anciens liens, plus proposées : aucun badge ne dit « Nouveau » ni « En cours ». */
export const VALEURS_ANCIENS_LIENS: ReadonlyArray<ValeurFiltreStatut> = ["new", "in_progress"];
export type ValeurFiltreStatut = (typeof VALEURS_FILTRE_STATUT)[number];

const reponseSchema = z.enum(REPONSES);
const statutSchema = z.enum(STATUTS);

export interface FiltreStatut {
  readonly valeur: ValeurFiltreStatut;
  readonly status: (typeof STATUTS)[number] | undefined;
  readonly replyStatus: (typeof REPONSES)[number] | undefined;
}

/**
 * `replyStatus` d'abord : c'est lui que la vue « À traiter » impose, et l'adresse ne doit pas pouvoir
 * l'élargir. Valeur inconnue (ou répétée dans l'adresse) : « Tous », sans erreur.
 */
export function lireFiltreStatut(params: {
  readonly status?: unknown;
  readonly replyStatus?: unknown;
}): FiltreStatut {
  for (const brut of [params.replyStatus, params.status]) {
    const reponse = reponseSchema.safeParse(brut);
    if (reponse.success)
      return { valeur: reponse.data, status: undefined, replyStatus: reponse.data };
  }
  const statut = statutSchema.safeParse(params.status);
  if (statut.success) return { valeur: statut.data, status: statut.data, replyStatus: undefined };
  return { valeur: "all", status: undefined, replyStatus: undefined };
}
