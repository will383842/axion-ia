/**
 * Libellé lisible de ce qu'une personne a demandé, pour son accusé de réception (fiche L1).
 *
 * Module PUR (le worker l'exécute sous tsx) : ni Next, ni Prisma, ni `@/env`.
 *
 * ⛔ Le `subType` vient d'une URL : il n'est JAMAIS recopié. Il sert de clé dans le catalogue
 * des formations ou dans la table fermée ci-dessous ; absent des deux, le libellé est `null`.
 */

import { getFormationV2 } from "../../content/formations/catalog-v2";

/** Les sous-types des pages `/implementation/*`, libellés alignés sur leur titre. */
const MISES_EN_PLACE: Readonly<Record<string, { readonly fr: string; readonly en: string }>> = {
  agents: { fr: "Assistants IA qui agissent", en: "AI agents" },
  chatbot: { fr: "Chatbot IA d’entreprise", en: "Enterprise AI chatbot" },
  "crm-erp": { fr: "IA dans votre logiciel de gestion", en: "AI for CRM and ERP" },
  documents: { fr: "Devis et documents", en: "AI document generation" },
  "ia-custom": { fr: "IA sur mesure", en: "Custom enterprise AI" },
  integrations: { fr: "IA dans vos outils", en: "AI in your existing tools" },
  "no-code": { fr: "L'IA dans vos scénarios Make, Zapier, n8n", en: "AI in your no-code tools" },
  processus: { fr: "Processus et validations", en: "Business process automation" },
  structuration: { fr: "Factures et PDF", en: "Business data structuring" },
};

export function libelleDemande(type: string, subType: unknown, locale: "fr" | "en"): string | null {
  if (typeof subType !== "string" || subType === "") return null;
  // Le catalogue des formations n'existe qu'en français (EN désactivé).
  if (type === "formation") return getFormationV2(subType)?.titreFr ?? null;
  if (type === "implementation" && Object.hasOwn(MISES_EN_PLACE, subType)) {
    return MISES_EN_PLACE[subType]![locale];
  }
  return null;
}
