// Lot 4 « Ma page web » : aiguillage des tâches `chef` et `analyse_locale` de la file `equipe-textes`.
// Le worker les connaît AVANT que l'application ne les émette (règle D8b, AGENTS.md).
// Dans cette version, la fonction ne fait que vérifier l'interrupteur : aucun appel au modèle,
// aucune lecture ni écriture de page. Les lots 5, 6 et 8 y branchent le comportement réel.
// Aucun nom ni texte en retour : des codes seulement.

import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

export type TacheAgent = "chef" | "analyse_locale";
export type IssueTacheAgent = "eteinte" | "non_implementee";

const INTERRUPTEUR_PAR_TACHE = {
  chef: CLES_EQUIPE.publicationAuto,
  analyse_locale: CLES_EQUIPE.analyseLocale,
} as const;

export async function executerTacheAgent(
  tache: TacheAgent,
  _ameliorationId: string,
): Promise<IssueTacheAgent> {
  if (!(await interrupteurEquipeActif(INTERRUPTEUR_PAR_TACHE[tache]))) return "eteinte";
  // Interrupteur allumé avant que le lot du comportement n'existe : rien n'est fait.
  return "non_implementee";
}
