// Moteur des gestes de la carte « appel réel ». Le vrai moteur n'existe pas encore : l'implémentation par défaut
// répond toujours « indisponible » et n'écrit rien. Un moteur simulé existe pour les tests seulement (__tests__).
import "server-only";

import type { GestesAppel, ResultatGeste } from "./contrat-appel";

const INDISPONIBLE = async (): Promise<ResultatGeste> => ({ ok: false, code: "indisponible" });

export const GESTES_INDISPONIBLES: GestesAppel = {
  prendre: INDISPONIBLE,
  noterEssai: INDISPONIBLE,
  noterContact: INDISPONIBLE,
  demanderMessage: INDISPONIBLE,
};

export function gestesAppel(): GestesAppel {
  return GESTES_INDISPONIBLES;
}
