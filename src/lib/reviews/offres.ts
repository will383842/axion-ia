// SSOT des 7 prestations qu'un avis peut noter (colonne `customer_reviews.offre`).
// Remplace la lecture de `service_line` SANS toucher à l'enum `ServiceSector`
// (partagé avec le moteur de contenu). Fichier PUR — importable client ET serveur.
// La liste est identique au CHECK SQL `customer_reviews_offre_check` (test dédié).

import type { ServiceSector } from "../../../prisma/generated/client";

export type OffreAvis =
  | "journee_ia"
  | "transformation"
  | "formation"
  | "audit"
  | "implementation"
  | "un_a_un"
  | "site_web";

export interface OffreMeta {
  readonly value: OffreAvis;
  readonly libelle: string;
  /** Le même nom avec son article, au milieu d'une phrase (« … pour la Journée IA »). */
  readonly avecArticle: string;
  /** Page publique où l'offre est présentée (sans préfixe de langue). */
  readonly chemin: string;
  /**
   * Valeur `ServiceSector` à écrire dans `service_line` pour que l'ancienne app
   * continue de lire l'avis ; `null` quand aucune valeur ne convient (Journée IA).
   */
  readonly serviceSector: ServiceSector | null;
}

export const OFFRES: readonly OffreMeta[] = [
  {
    value: "journee_ia",
    libelle: "Journée IA",
    avecArticle: "la Journée IA",
    chemin: "/journee-ia",
    serviceSector: null,
  },
  {
    value: "transformation",
    libelle: "Transformation de l'entreprise grâce à l'IA",
    avecArticle: "la transformation de l'entreprise grâce à l'IA",
    chemin: "/implementation",
    serviceSector: "implementations",
  },
  {
    value: "formation",
    libelle: "Formation IA",
    avecArticle: "la formation IA",
    chemin: "/formations",
    serviceSector: "interventions_formations",
  },
  {
    value: "audit",
    libelle: "Audit IA",
    avecArticle: "l'audit IA",
    chemin: "/audit",
    serviceSector: "audits",
  },
  {
    value: "implementation",
    libelle: "Mise en place de l'IA",
    avecArticle: "la mise en place de l'IA",
    chemin: "/implementation",
    serviceSector: "implementations",
  },
  {
    value: "un_a_un",
    libelle: "Accompagnement 1-à-1",
    avecArticle: "l'accompagnement 1-à-1",
    chemin: "/un-a-un",
    serviceSector: "un_a_un",
  },
  {
    value: "site_web",
    libelle: "Site web augmenté par l'IA",
    avecArticle: "le site web augmenté par l'IA",
    chemin: "/sites-web-augmentes",
    serviceSector: "sites_web_augmentes",
  },
] as const;

export const OFFRE_VALUES: readonly OffreAvis[] = OFFRES.map((o) => o.value);

const PAR_VALEUR: ReadonlyMap<string, OffreMeta> = new Map(OFFRES.map((o) => [o.value, o]));

export function getOffre(valeur: string | null | undefined): OffreMeta | undefined {
  return valeur ? PAR_VALEUR.get(valeur) : undefined;
}

export function isOffre(valeur: unknown): valeur is OffreAvis {
  return typeof valeur === "string" && PAR_VALEUR.has(valeur);
}
