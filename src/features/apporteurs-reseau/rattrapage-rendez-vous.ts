// RATTRAPAGE : donner sa fiche à chaque rendez-vous apporteur (décision de Will, 03/12/2026 ; refondu 07/12/2026).
//
// Ce module n'est plus qu'un adaptateur du script `scripts/rattrapage-rendez-vous-apporteurs.ts` : la
// règle (rattacher à la fiche de l'adresse, sinon au nom, sinon CRÉER la fiche) vit dans
// `server/calendly/assurer-fiche-apporteur.ts`, la même que l'enrichissement, la console et la passe
// `refresh` du worker (toutes les 10 min).
//
// 🔴 Garde-fous (hérités de la fonction commune) :
//   · SEULE L'ADRESSE CONFIRMÉE PAR L'API CALENDLY décide ;
//   · jamais d'écrasement : la condition « rattaché à rien » est DANS la transaction ;
//   · écriture non destructive : `submissions.create` + `linked_submission_id` NULL → id ; aucune
//     suppression, aucune fusion, AUCUN e-mail ;
//   · le rapport ne contient que des nombres ; en essai, une liste `eventId / décision / motif` SANS nom ni adresse.
// Idempotent. Aucune dépendance Next (worker + script).

import {
  rattraperFichesApporteur,
  type LigneRattrapage,
} from "@/server/calendly/assurer-fiche-apporteur";

export const LOT_RATTRAPAGE_RENDEZ_VOUS = 200;

export interface BilanRattrapageRendezVous {
  /** Rendez-vous apporteur non rattachés examinés. */
  examines: number;
  /** Fiches créées à ce passage (en essai : qui le seraient). */
  crees: number;
  /** Rattachés à une fiche existante (en essai : qui le seraient). */
  rattaches: number;
  /** Posés entre-temps par un autre passage ou à la main. */
  dejaRattaches: number;
  /** Adresse non confirmée par Calendly, ou fiche suspecte : laissés à un humain. */
  sansFiche: number;
  /** Plusieurs fiches au même nom, sans adresse commune : laissés à un humain. */
  ambigus: number;
  /** Exceptions (clé d'empreinte absente, panne de base). */
  erreurs: number;
  /** En essai seulement : ni nom ni adresse. */
  lignes?: LigneRattrapage[];
}

export async function rattraperRendezVousApporteurs(
  options: { essai?: boolean; lot?: number } = {},
): Promise<BilanRattrapageRendezVous> {
  const b = await rattraperFichesApporteur({
    essai: options.essai === true,
    lot: options.lot ?? LOT_RATTRAPAGE_RENDEZ_VOUS,
    // Passage manuel : plus de relectures que les 5 de la tâche toutes les 10 min.
    relecturesApiMax: 20,
  });
  const ignores = b.ignores;
  const rattacheEntreTemps = ignores["rattache_entre_temps"] ?? 0;
  const ambigus = ignores["homonymes_a_verifier"] ?? 0;
  const sansFiche = Object.entries(ignores)
    .filter(([m]) => m !== "homonymes_a_verifier" && m !== "rattache_entre_temps")
    .reduce((n, [, v]) => n + (v ?? 0), 0);
  return {
    examines: b.examines,
    crees: b.crees,
    rattaches: b.rattaches,
    dejaRattaches: b.dejaRattaches + rattacheEntreTemps,
    sansFiche,
    ambigus,
    erreurs: b.erreurs,
    ...(b.lignes ? { lignes: b.lignes } : {}),
  };
}
