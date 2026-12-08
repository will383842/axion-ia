/**
 * Table de correspondance « secteur de ville → secteur des pages ».
 *
 * Le site porte plusieurs listes de secteurs qui ne se recouvrent pas : les 10 secteurs des
 * pages (`src/content/sectors.ts`, = enum `Secteur` de la matrice), les 46 secteurs des villes
 * (`SECTEURS_USAGES`) et les étiquettes de la base de connaissances (`kbSectorTags`). Cette
 * table rattache chaque secteur de ville à UN secteur de page, ou à `null` quand le site n'a
 * aucune page pour lui (le contenu est alors rédigé sans fiche de secteur de la matrice).
 *
 * Module PUR. Chaque clé de `SECTEURS_USAGES` y figure (le type `Record` l'impose, un test le
 * vérifie aussi).
 */

import type { SecteurUsage } from "@/content/villes/catalogue-usages-ia";
import type { Secteur } from "./sector-pain-matrix";

export const SECTEUR_PAGE_DES_USAGES: Readonly<Record<SecteurUsage, Secteur | null>> = {
  // Comptabilité & finance
  "banque-finance": "comptabilite_finance",
  assurance: "comptabilite_finance",
  // BTP & immobilier
  "construction-batiment": "btp_immobilier",
  immobilier: "btp_immobilier",
  // Restauration & hôtellerie
  "hotellerie-restauration": "restauration_hotellerie",
  tourisme: "restauration_hotellerie",
  // Santé & médecine
  sante: "sante_medecine",
  pharmacie: "sante_medecine",
  biotech: "sante_medecine",
  // Juridique
  juridique: "juridique",
  // Commerce & retail
  "commerce-detail": "commerce_retail",
  "e-commerce": "commerce_retail",
  "mode-luxe": "commerce_retail",
  // Industrie & logistique
  "industrie-manufacturiere": "industrie_logistique",
  "mecanique-precision": "industrie_logistique",
  automobile: "industrie_logistique",
  aeronautique: "industrie_logistique",
  defense: "industrie_logistique",
  chimie: "industrie_logistique",
  textile: "industrie_logistique",
  horlogerie: "industrie_logistique",
  "porcelaine-ceramique": "industrie_logistique",
  energie: "industrie_logistique",
  environnement: "industrie_logistique",
  bioeconomie: "industrie_logistique",
  agroalimentaire: "industrie_logistique",
  logistique: "industrie_logistique",
  transport: "industrie_logistique",
  "maritime-portuaire": "industrie_logistique",
  // Artisanat & services
  artisanat: "artisanat_services",
  "professions-liberales": "artisanat_services",
  "services-aux-entreprises": "artisanat_services",
  conseil: "artisanat_services",
  "communication-medias": "artisanat_services",
  audiovisuel: "artisanat_services",
  "jeu-video": "artisanat_services",
  "arts-creatif-design": "artisanat_services",
  "it-numerique": "artisanat_services",
  "logiciel-edition": "artisanat_services",
  cybersecurite: "artisanat_services",
  // Collectivités & secteur public
  "administration-publique": "collectivites_public",
  "formation-enseignement": "collectivites_public",
  recherche: "collectivites_public",
  // Aucune page secteur sur le site
  viticulture: null,
  "agriculture-elevage": null,
  associations: null,
};

/**
 * Étiquette de la base de connaissances (`KB_SECTOR_TAGS`) que porte un secteur de ville, quand
 * il en a une. Sert à vérifier la cohérence avec les `kbSectorTags` de `src/content/sectors.ts`.
 */
export const ETIQUETTE_KB_DES_USAGES: Readonly<Partial<Record<SecteurUsage, string>>> = {
  "banque-finance": "banque-finance",
  "construction-batiment": "construction-btp",
  immobilier: "immobilier-pro",
  tourisme: "tourisme-affaires",
  biotech: "sante-biotech",
  juridique: "juridique",
  "commerce-detail": "retail-e-commerce",
  "e-commerce": "retail-e-commerce",
  "industrie-manufacturiere": "industrie-manufacturiere",
  logistique: "logistique-supply-chain",
  conseil: "conseil-affaires",
  "administration-publique": "administration-publique",
  "formation-enseignement": "enseignement-recherche",
  recherche: "enseignement-recherche",
};

/** Étiquettes de la base de connaissances qui n'existent dans aucune liste de villes. */
export const ETIQUETTES_KB_SANS_VILLE: Readonly<Record<string, Secteur>> = {
  "dispositifs-medicaux": "sante_medecine",
  "cosmetique-beaute": "commerce_retail",
  "distribution-grande-conso": "commerce_retail",
};

/** Étiquette partagée par plusieurs secteurs de page : elle n'est rattachée qu'à un seul. */
export const ETIQUETTES_KB_PARTAGEES: ReadonlySet<string> = new Set(["conseil-affaires"]);

/** Secteur de page d'un secteur de ville (`null` : aucune page, ou secteur inconnu). */
export function secteurDePage(usage: string): Secteur | null {
  return (
    (SECTEUR_PAGE_DES_USAGES as Readonly<Record<string, Secteur | null | undefined>>)[usage] ?? null
  );
}
