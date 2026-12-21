import type { StackTool } from "@/content/stack-ia";
import type { StackToolDetail } from "@/content/stack-ia-details";

/** Les quatre questions d'une fiche outil, dérivées des données de l'outil (jamais inventées). VISIBLES et dans le FAQPage. */
export function questionsOutil2027(
  tool: StackTool,
  detail: StackToolDetail,
): ReadonlyArray<{ q: string; r: string }> {
  const fr = tool.fr;
  const fiche = detail.fr;
  return [
    {
      q: `Pourquoi Axion-IA.com utilise-t-il ${tool.name} ?`,
      r: `${fr.useCase} ${fiche.axionVerdict}`,
    },
    {
      q: `${tool.name} est-il indispensable ?`,
      r: fiche.summary,
    },
    {
      q: "Quelles sont ses limites ?",
      r: `${fiche.cons.join(" ; ")}. ${fr.whenToAvoid.join(" ; ")}.`,
    },
    {
      q: "Quand s’en servir ?",
      r: `${fr.whenToUse.join(" ; ")}. Pour tout engagement, prix ou décision, la personne responsable reste celle qui valide.`,
    },
  ];
}

export function titreOutil2027(tool: StackTool): string {
  return `${tool.name} en entreprise : à quoi ça sert · Axion-IA.com`;
}

export function descriptionOutil2027(tool: StackTool): string {
  return `Ce que ${tool.name} fait concrètement en entreprise, ses limites, les outils comparables et le verdict d’Axion-IA.com, pour savoir quand vous en servir.`;
}
