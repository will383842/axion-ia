import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";

import { consoleV10Active } from "./interrupteur-console-v10";

/**
 * Réseau d'apporteurs — ce que la barre latérale de la console reçoit (lot DS-20).
 *
 * `undefined` tant que `APPORTEUR_CONSOLE_V10_ENABLED` n'est pas « true » : la barre est alors celle
 * d'avant, sans autre lecture. Allumé, trois entrées dépendent chacune de leur propre interrupteur
 * (absent = éteint, exactement « true », lu à CHAQUE appel) :
 *   · Pilotage : FAUX EN DUR, la route `/apporteurs/pilotage` n'existe pas encore (lot P2i) ;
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
    // À brancher sur leurs interrupteurs (APPORTEUR_PILOTAGE_CONSOLE_ENABLED, APPORTEUR_RETOURS_ENABLED)
    // quand les lots P2i et E3 seront fusionnés : tant que la page n'existe pas, l'entrée mènerait à un 404.
    pilotage: false,
    retours: false,
    challenges: challengesConsoleActifs(),
  };
}
