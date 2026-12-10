import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";

import { consoleV10Active } from "./interrupteur-console-v10";

/**
 * Réseau d'apporteurs — ce que la barre latérale de la console reçoit (lot DS-20).
 *
 * `undefined` tant que `APPORTEUR_CONSOLE_V10_ENABLED` n'est pas « true » : la barre est alors celle
 * d'avant, sans autre lecture. Allumé, trois entrées dépendent chacune de leur propre interrupteur
 * (absent = éteint, exactement « true », lu à CHAQUE appel) :
 *   · Pilotage : `APPORTEUR_PILOTAGE_CONSOLE_ENABLED` (lot P2i d'EXEC-FILE, la page vient avec lui) ;
 *   · Retours : `APPORTEUR_RETOURS_ENABLED` (lot E3, idem) ;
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
    pilotage: process.env.APPORTEUR_PILOTAGE_CONSOLE_ENABLED === "true",
    retours: process.env.APPORTEUR_RETOURS_ENABLED === "true",
    challenges: challengesConsoleActifs(),
  };
}
