import { familleVisuelle } from "@/lib/knowledge/visuel-fiche";
import { LIBELLE_PAR_DEFAUT_2027, familleFiche2027 } from "../../../_v2027/contenu-2027";

/**
 * Textes de la page N (N ≥ 2) de la base de connaissances v2027, « le tiroir à fiches ».
 * Les fiches viennent de la base ; ici, le cadre de la page. Aucun prix, aucune durée, aucun chiffre de gain.
 */
export const titreMetaKbPage2027 = (page: number): string =>
  `Base de connaissances IA : fiches, page ${page}`;

export const descriptionMetaKbPage2027 = (page: number): string =>
  `Page ${page} de la base de connaissances d’Axion-IA.com : chiffres sourcés, méthodes, comparatifs et définitions sur l’IA en entreprise, pour décider.`;

export const h1KbPage2027 = (page: number) =>
  ({
    avant: "Base de connaissances IA\u00a0: ",
    accent: "les fiches",
    apres: `, page ${page}`,
  }) as const;

/** Réponse courte, propre à chaque numéro de page (30 à 45 mots). `plage` est nulle quand la page n'a aucune fiche. */
export function brefKbPage2027(
  page: number,
  plage: { de: number; a: number; total: number } | null,
): string {
  const fiches = plage ? ` : les fiches ${plage.de} à ${plage.a} sur ${plage.total}` : "";
  return `Page ${page} de la base de connaissances d’Axion-IA.com${fiches}. Chaque fiche donne un chiffre sourcé, une méthode, un comparatif ou une définition sur l’IA en entreprise, avec ses sources, pour décider simplement.`;
}

/** Libellé court de l'onglet d'une fiche, et teinte de l'onglet (jetons de la charte, posés par la feuille). */
export const ONGLETS_2027: Readonly<Record<string, { nom: string; teinte: string }>> = {
  article: { nom: "Article", teinte: "brique" },
  industry_use_case: { nom: "Exemple", teinte: "safran" },
  case_study: { nom: "Cas concret", teinte: "safran" },
  guide: { nom: "Guide", teinte: "brique" },
  methodology: { nom: "Méthode", teinte: "brique" },
  comparison: { nom: "Comparatif", teinte: "mocha" },
  faq: { nom: "Question", teinte: "peche" },
  glossary_term: { nom: "Définition", teinte: "peche" },
  tool_review: { nom: "Outils", teinte: "mocha" },
  tool_card: { nom: "Outils", teinte: "mocha" },
  automation_recipe: { nom: "Automatisation", teinte: "brique" },
  roi_calculator_template: { nom: "Calcul", teinte: "safran" },
  implementation_playbook: { nom: "Méthode", teinte: "brique" },
  secteur_brief: { nom: "Secteur", teinte: "sable" },
  dept_brief: { nom: "Fonction", teinte: "sable" },
  metier_brief: { nom: "Métier", teinte: "sable" },
  competence_boost: { nom: "Compétence", teinte: "peche" },
  fact: { nom: "Chiffre", teinte: "safran" },
};

const ONGLET_PAR_DEFAUT = { nom: LIBELLE_PAR_DEFAUT_2027, teinte: "sable" };

/** Onglet des fiches importées, qui partagent toutes le même type (cf. `familleFiche2027`). */
const ONGLETS_FAMILLE = {
  reglement: { nom: "Règlement", teinte: "mocha" },
  chiffre: { nom: "Chiffre", teinte: "safran" },
  territoire: { nom: "Territoire", teinte: "peche" },
  repere: ONGLET_PAR_DEFAUT,
} as const;

export function onglet2027(type: string, slug: string): { nom: string; teinte: string } {
  const famille = familleFiche2027(type, slug);
  if (!famille) return ONGLETS_2027[type] ?? ONGLET_PAR_DEFAUT;
  // Familles mêlées (audit, formation, mise en place, sites) : le libellé de leur famille visuelle, onglet sable.
  if (famille === "repere") return { nom: familleVisuelle(slug, type).libelle, teinte: "sable" };
  return ONGLETS_FAMILLE[famille];
}
