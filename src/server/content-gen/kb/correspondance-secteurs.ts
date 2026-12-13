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
  "banque-finance": null,
  assurance: null,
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
  aeronautique: null,
  defense: null,
  chimie: "industrie_logistique",
  textile: "industrie_logistique",
  horlogerie: "industrie_logistique",
  "porcelaine-ceramique": "industrie_logistique",
  energie: null,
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
  audiovisuel: null,
  "jeu-video": null,
  "arts-creatif-design": "artisanat_services",
  "it-numerique": null,
  "logiciel-edition": null,
  cybersecurite: null,
  // Collectivités & secteur public
  "administration-publique": "collectivites_public",
  "formation-enseignement": null,
  recherche: null,
  // Aucune page secteur sur le site, ou métier trop éloigné de celui de la page voisine
  viticulture: null,
  "agriculture-elevage": null,
  associations: null,
};

/**
 * Étiquette de la base de connaissances (`KB_SECTOR_TAGS`) que porte un secteur de ville, quand
 * il en a une. Sert à vérifier la cohérence avec les `kbSectorTags` de `src/content/sectors.ts`.
 */
export const ETIQUETTE_KB_DES_USAGES: Readonly<Partial<Record<SecteurUsage, string>>> = {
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
};

/** Étiquettes de la base de connaissances sans secteur de ville rattaché à une page. */
export const ETIQUETTES_KB_SANS_VILLE: Readonly<Record<string, Secteur>> = {
  "banque-finance": "comptabilite_finance",
  "enseignement-recherche": "collectivites_public",
  "dispositifs-medicaux": "sante_medecine",
  "cosmetique-beaute": "commerce_retail",
  "distribution-grande-conso": "commerce_retail",
};

/** Étiquette partagée par plusieurs secteurs de page : elle n'est rattachée qu'à un seul. */
export const ETIQUETTES_KB_PARTAGEES: ReadonlySet<string> = new Set(["conseil-affaires"]);

/** Secteur de page d'un secteur de ville (`null` : aucune page, ou secteur inconnu). */
export function secteurDePage(usage: string): Secteur | null {
  if (!Object.prototype.hasOwnProperty.call(SECTEUR_PAGE_DES_USAGES, usage)) return null;
  return SECTEUR_PAGE_DES_USAGES[usage as SecteurUsage];
}
