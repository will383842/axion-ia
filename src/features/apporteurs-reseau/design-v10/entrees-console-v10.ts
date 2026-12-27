import { pilotageConsoleActif } from "@/features/apporteurs-reseau/console/pilotage/interrupteur";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";

import { consoleV10Active } from "./interrupteur-console-v10";

/**
 * Réseau d'apporteurs — ce que la barre latérale de la console reçoit (lot DS-20).
 *
 * `undefined` tant que `APPORTEUR_CONSOLE_V10_ENABLED` n'est pas « true » : la barre est alors celle
 * d'avant, sans autre lecture. Allumé, trois entrées dépendent chacune de leur propre interrupteur
 * (absent = éteint, exactement « true », lu à CHAQUE appel) :
 *   · Pilotage : `APPORTEUR_PILOTAGE_CONSOLE_ENABLED` (lot 6-E1) ;
 *   · Retours : FAUX EN DUR, la route `/apporteurs/retours` n'existe pas encore (lot E3) ;
 *   · Challenges et primes : `APPORTEUR_CHALLENGES_CONSOLE_ENABLED`, donc masquée tant que la vague
 *     challenges n'est pas allumée.
 */
export interface EntreesApporteursV10 {
  readonly pilotage: boolean;
  readonly retours: boolean;
  readonly challenges: boolean;
}

export function entreesApporteursV10(): EntreesApporteursV10 | undefined {
  if (!consoleV10Active()) return undefined;
  return {
    pilotage: pilotageConsoleActif(),
    // À brancher sur APPORTEUR_RETOURS_ENABLED quand le lot E3 sera fusionné : tant que la page
    // n'existe pas, l'entrée mènerait à un 404.
    retours: false,
    challenges: challengesConsoleActifs(),
  };
}
