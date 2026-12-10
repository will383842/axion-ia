// Lot 4 « Ma page web » : aiguillage des tâches `chef` et `analyse_locale` de la file `equipe-textes`.
// Le worker les connaît AVANT que l'application ne les émette (règle D8b, AGENTS.md).
// `analyse_locale` : comportement du lot 8. `chef` : seulement l'interrupteur, les lots 5 et 6 y branchent le reste.
// Aucun nom ni texte en retour : des codes seulement.

import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

export type TacheAgent = "chef" | "analyse_locale";
export type IssueTacheAgent = "eteinte" | "non_implementee" | "terminee" | "repli" | "ignoree";

const INTERRUPTEUR_PAR_TACHE = {
  chef: CLES_EQUIPE.preparationAuto,
  analyse_locale: CLES_EQUIPE.analyseLocale,
} as const;

export async function executerTacheAgent(
  tache: TacheAgent,
  ameliorationId: string,
): Promise<IssueTacheAgent> {
  if (tache === "analyse_locale") {
    // Lot 8 : le comportement réel. Import paresseux (Prisma et le client du modèle).
    const { executerAnalyseLocale } = await import("./analyse-locale/analyser");
    return executerAnalyseLocale(ameliorationId);
  }
  if (!(await interrupteurEquipeActif(INTERRUPTEUR_PAR_TACHE[tache]))) return "eteinte";
  // Interrupteur allumé avant que le lot du comportement n'existe : rien n'est fait.
  return "non_implementee";
}
