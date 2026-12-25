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
  const complet = `${tool.name} en entreprise : à quoi ça sert · Axion-IA.com`;
  // Nom d'outil long (« Microsoft Copilot 365 ») : forme courte, pour tenir en 62 caractères marque comprise.
  return complet.length <= 62 ? complet : `${tool.name} en entreprise : usages · Axion-IA.com`;
}

/**
 * Description propre à chaque outil, écrite à la main depuis sa fiche (`stack-ia.ts`, `stack-ia-details.ts` : usage,
 * résumé). 120 à 155 caractères. Avant (audit GEO du 22/12/2026) : une seule phrase de gabarit pour les onze fiches,
 * où seul le nom changeait (ressemblance de 0,92 entre pages sœurs).
 */
export const DESCRIPTIONS_OUTILS_2027: Readonly<Record<string, string>> = {
  claude:
    "Claude en entreprise : analyse de longs documents, rapports structurés et rédaction nuancée. Ses limites, les outils comparables, l’avis d’Axion-IA.com.",
  chatgpt:
    "ChatGPT en entreprise : reformuler, chercher des idées, créer des images. L’outil que les équipes ouvrent en premier ; ses limites et quand s’en servir.",
  "copilot-365":
    "Microsoft Copilot 365 en entreprise : l’IA déjà reliée à Outlook, Word, Excel, Teams et PowerPoint. Ce qu’il fait bien, ses limites, quand le choisir.",
  granola:
    "Granola en entreprise : il transcrit vos réunions Zoom, Meet ou Teams sans robot dans l’appel et rend un compte rendu structuré. Limites et usages.",
  perplexity:
    "Perplexity en entreprise : des réponses sourcées et à jour pour la veille, l’analyse de marché et les notes commerciales. Limites et outils comparables.",
  cursor:
    "Cursor en entreprise : un éditeur de code avec IA, qui complète, explique et réécrit sur plusieurs fichiers. Pour qui, avec quelles limites, face à quoi.",
  "claude-code":
    "Claude Code en entreprise : un agent en ligne de commande qui lit, écrit et teste le code d’un dépôt, sous supervision. Usages, limites, outils voisins.",
  v0: "v0 en entreprise : décrire une page en langage courant et obtenir une maquette web en code, pour un prototype ou une page d’essai. Usages et limites.",
  n8n: "n8n en entreprise : relier vos IA à vos outils (CRM, messagerie, ERP) par des automatisations hébergées chez vous. Ce qu’il fait, ses limites, le verdict.",
  "vercel-ai-sdk":
    "Vercel AI SDK en entreprise : la brique pour intégrer un assistant ou un chatbot dans votre propre application web. Usages, limites, outils comparables.",
  midjourney:
    "Midjourney en entreprise : des images soignées pour vos campagnes, vos illustrations et vos planches d’ambiance. Ses limites et quand s’en servir.",
};

/** Dernier secours pour un outil ajouté sans description : sa première phrase d'usage, sinon la forme générale. */
function descriptionDeSecours(tool: StackTool): string {
  const usage = tool.fr.useCase.replace(/'/g, "’").split(/(?<=[.!?])\s+/)[0] ?? "";
  const phrase = `${tool.name} en entreprise : ${usage.charAt(0).toLowerCase()}${usage.slice(1)}`;
  return phrase.length >= 120 && phrase.length <= 155
    ? phrase
    : `Ce que ${tool.name} fait concrètement en entreprise, ses limites, les outils comparables et le verdict d’Axion-IA.com, pour savoir quand vous en servir.`;
}

export function descriptionOutil2027(tool: StackTool): string {
  return DESCRIPTIONS_OUTILS_2027[tool.id] ?? descriptionDeSecours(tool);
}
