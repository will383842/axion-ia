// Lot 4 « Ma page web » : aiguillage des tâches `chef` et `analyse_locale` de la file `equipe-textes`.
// Le worker les connaît AVANT que l'application ne les émette (règle D8b, AGENTS.md).
// Lot 5 : `chef` prépare la page (`executerChef`) et s'arrête à « prête » ; il ne publie jamais.
// Lot 8 : `analyse_locale` est confiée au module d'analyse.
// Aucun nom ni texte en retour : des codes seulement.

import type { IssueChef } from "@/server/equipe/chef/executer";

export type TacheAgent = "chef" | "analyse_locale";
export type IssueTacheAgent =
  | "eteinte"
  | "non_implementee"
  | "terminee"
  | "repli"
  | "ignoree"
  | IssueChef;

export async function executerTacheAgent(
  tache: TacheAgent,
  ameliorationId: string,
): Promise<IssueTacheAgent> {
  if (tache === "chef") {
    // `executerChef` relit lui-même l'interrupteur : éteint, rien n'est appelé et la fiche retrouve son statut.
    const { executerChef } = await import("@/server/equipe/chef/executer");
    return executerChef(ameliorationId);
  }
  // Lot 8 : le comportement réel. Import paresseux (Prisma et le client du modèle).
  const { executerAnalyseLocale } = await import("./analyse-locale/analyser");
  return executerAnalyseLocale(ameliorationId);
}
