/**
 * Branchement réel de l'analyste hebdomadaire sur le fournisseur Anthropic existant.
 *
 * Une seule tâche par semaine : pas de réservation préalable (le fournisseur vérifie le plafond
 * avant l'appel et journalise le coût réel dans `CostLedger`). Modèle imposé Opus 5.5.
 * Le worker n'appelle cette fabrique qu'après l'interrupteur et le contrôle de stub.
 */

import { anthropicProvider } from "@/server/content-gen/providers/anthropic";
import { MODELE_ANALYSTE, type AppelAnalyste } from "./analyste";

export function creerAppelAnalysteAnthropic(): AppelAnalyste {
  return async ({ system, user, maxTokens, modele }) => {
    if (modele !== MODELE_ANALYSTE) {
      throw new Error(`Modèle d'analyse refusé : ${modele}`);
    }
    const reponse = await anthropicProvider.generate({
      jobId: "chaine-analyse-hebdo",
      contentType: "chaine_analyse_hebdo",
      role: "text",
      model: modele,
      systemPrompt: system,
      userPrompt: user,
      maxTokens,
      stream: false,
      responseFormatJson: false,
    });
    return { texte: reponse.output, coutUsd: reponse.costUsd };
  };
}
